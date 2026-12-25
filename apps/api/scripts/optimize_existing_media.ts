/**
 * Backfill de otimização das imagens já existentes no bucket de mídia
 * (gs://paroquia-sbj-vila-guarani-media), migradas por scraping do site
 * antigo e nunca comprimidas/redimensionadas (raw JPEG/PNG grandes).
 *
 * Decisão do cliente (issue #154, opção 2): como o otimizador nativo do
 * Next (`/_next/image`) é desabilitado por design pelo adapter do Firebase
 * App Hosting em produção, a compensação é pré-otimizar as imagens na
 * origem. Uploads NOVOS do admin já passam por `uploadAdminImage`
 * (WebP + mini via sharp) — este script cobre o HISTÓRICO.
 *
 * REGRA CRÍTICA: o objeto é SOBRESCRITO no MESMO `objectPath` (mesmo nome,
 * mesma extensão) — a URL pública não muda. Isso é intencional: nenhuma
 * referência em Firestore/postContent/código precisa ser reescrita.
 *
 * O que faz:
 *   - Lista todos os objetos do bucket.
 *   - Filtra candidatos: .jpg/.jpeg/.png (pula .gif — nunca reprocessado,
 *     mesma regra de `uploadAdminImage`; pula .webp — já passou pelo
 *     pipeline novo).
 *   - Para cada candidato, baixa, lê metadata via sharp; pula se já está
 *     "magro" (< SKIP_MAX_BYTES e largura <= SKIP_MAX_WIDTH) para não
 *     reprocessar à toa.
 *   - Redimensiona (mantendo aspect ratio, largura máxima 1920px,
 *     `withoutEnlargement: true` — nunca aumenta imagem menor) e
 *     recomprime (jpeg quality ~80 / png compressionLevel 9), mantendo o
 *     MESMO formato/extensão do objeto original.
 *   - ANTES de sobrescrever, grava uma linha no manifesto local
 *     (MANIFEST_PATH) com objectPath + tamanho original + tamanho novo —
 *     só é gravada depois que o upload realmente confirma sucesso (ver
 *     ordem das operações abaixo), para o manifesto nunca mentir sobre o
 *     que foi de fato alterado no bucket.
 *   - Roda em lotes pequenos (BATCH_SIZE) com um delay entre lotes, para
 *     não estourar memória/rate limit.
 *
 * Segurança / rollback:
 *   - --dry-run (padrão): baixa, decide, calcula o tamanho novo, mas NÃO
 *     sobrescreve nada no bucket nem grava manifesto.
 *   - --execute: efetivamente sobrescreve os objetos.
 *   - Idempotente: uma vez otimizada, a imagem fica abaixo do limiar de
 *     skip e não é reprocessada em execuções futuras.
 *
 * Autenticação: usa Application Default Credentials (ADC) via
 * `@google-cloud/storage`, igual ao resto do projeto (ver
 * src/services/mediaStorage.ts). Localmente, configure com
 * `gcloud auth application-default login` ou aponte
 * GOOGLE_APPLICATION_CREDENTIALS para um service account JSON.
 *
 * Uso:
 *   npx tsx scripts/optimize_existing_media.ts [--dry-run|--execute] [--limit N]
 */
import fs from "fs";
import path from "path";
import { Storage } from "@google-cloud/storage";
import sharp from "sharp";

const BUCKET_NAME = process.env.MEDIA_BUCKET_NAME ?? "paroquia-sbj-vila-guarani-media";
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID ?? "paroquia-sbj-vila-guarani";

const MANIFEST_PATH = process.env.BACKFILL_MANIFEST_PATH ?? "/tmp/media-backfill-manifest.json";

const MAX_WIDTH = 1920;
const JPEG_QUALITY = 80;
const PNG_COMPRESSION_LEVEL = 9;

// Pula imagens já "magras": abaixo deste tamanho E já dentro da largura máxima.
const SKIP_MAX_BYTES = 300 * 1024;
const SKIP_MAX_WIDTH = MAX_WIDTH;

const BATCH_SIZE = 10;
const BATCH_DELAY_MS = 500;

const CANDIDATE_EXT_RE = /\.(jpe?g|png)$/i;

const storage = new Storage({ projectId: PROJECT_ID });

interface ManifestEntry {
  objectPath: string;
  originalBytes: number;
  newBytes: number;
  originalWidth: number | null;
  newWidth: number | null;
  processedAt: string;
}

function loadManifest(): ManifestEntry[] {
  if (!fs.existsSync(MANIFEST_PATH)) return [];
  try {
    return JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf-8"));
  } catch {
    return [];
  }
}

function appendManifest(entry: ManifestEntry): void {
  const current = loadManifest();
  current.push(entry);
  fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });
  const tmp = `${MANIFEST_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(current, null, 2), "utf-8");
  fs.renameSync(tmp, MANIFEST_PATH);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Reprocessa um buffer de imagem mantendo o MESMO formato (extensão). Retorna null se não valer a pena (resultado maior ou igual, ou já "magra"). */
async function optimizeBuffer(
  buffer: Buffer,
  ext: string
): Promise<{ output: Buffer; originalWidth: number | null } | null> {
  const img = sharp(buffer);
  const metadata = await img.metadata();
  const originalWidth = metadata.width ?? null;

  const alreadyLean =
    buffer.length < SKIP_MAX_BYTES && (originalWidth === null || originalWidth <= SKIP_MAX_WIDTH);
  if (alreadyLean) return null;

  let pipeline = img.resize({ width: MAX_WIDTH, withoutEnlargement: true });
  if (ext === "png") {
    pipeline = pipeline.png({ compressionLevel: PNG_COMPRESSION_LEVEL });
  } else {
    // jpg/jpeg
    pipeline = pipeline.jpeg({ quality: JPEG_QUALITY, mozjpeg: true });
  }

  const output = await pipeline.toBuffer();
  if (output.length >= buffer.length) return null; // não compensou, mantém original

  return { output, originalWidth };
}

async function main() {
  const args = process.argv.slice(2);
  const execute = args.includes("--execute");
  const dryRun = !execute; // padrão seguro: dry-run
  const limitArg = args.find((a) => a.startsWith("--limit"));
  const limit = limitArg ? Number(limitArg.split("=")[1]) : undefined;

  console.log(`[start] bucket=${BUCKET_NAME} modo=${dryRun ? "DRY-RUN (nada será gravado)" : "EXECUTE (vai sobrescrever objetos)"}`);

  const bucket = storage.bucket(BUCKET_NAME);
  const [allFiles] = await bucket.getFiles();
  console.log(`[listagem] total de objetos no bucket: ${allFiles.length}`);

  let candidates = allFiles.filter((f) => CANDIDATE_EXT_RE.test(f.name));
  if (limit) candidates = candidates.slice(0, limit);
  console.log(`[listagem] candidatos (jpg/jpeg/png): ${candidates.length}`);

  let processed = 0;
  let skipped = 0;
  let errors = 0;
  let bytesOriginalTotal = 0;
  let bytesNewTotal = 0;

  for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
    const batch = candidates.slice(i, i + BATCH_SIZE);

    await Promise.all(
      batch.map(async (file) => {
        const objectPath = file.name;
        const extMatch = objectPath.match(CANDIDATE_EXT_RE);
        const ext = (extMatch ? extMatch[1] : "jpg").toLowerCase().replace("jpeg", "jpg");

        try {
          const [buffer] = await file.download();
          const result = await optimizeBuffer(buffer, ext === "jpg" ? "jpg" : ext);

          if (!result) {
            skipped++;
            return;
          }

          const { output, originalWidth } = result;
          const newMeta = await sharp(output).metadata();

          if (dryRun) {
            console.log(
              `[dry-run] ${objectPath}: ${buffer.length} -> ${output.length} bytes (largura ${originalWidth ?? "?"} -> ${newMeta.width ?? "?"})`
            );
            bytesOriginalTotal += buffer.length;
            bytesNewTotal += output.length;
            processed++;
            return;
          }

          const contentType = ext === "png" ? "image/png" : "image/jpeg";
          await file.save(output, {
            contentType,
            metadata: { cacheControl: "public, max-age=31536000, immutable" },
          });

          appendManifest({
            objectPath,
            originalBytes: buffer.length,
            newBytes: output.length,
            originalWidth,
            newWidth: newMeta.width ?? null,
            processedAt: new Date().toISOString(),
          });

          bytesOriginalTotal += buffer.length;
          bytesNewTotal += output.length;
          processed++;
        } catch (err) {
          errors++;
          console.error(`[erro] ${objectPath}:`, err instanceof Error ? err.message : err);
        }
      })
    );

    console.log(
      `[progresso] ${Math.min(i + BATCH_SIZE, candidates.length)}/${candidates.length} — processados=${processed} pulados=${skipped} erros=${errors}`
    );

    if (i + BATCH_SIZE < candidates.length) await sleep(BATCH_DELAY_MS);
  }

  console.log("\n=== Resumo ===");
  console.log(`candidatos avaliados: ${candidates.length}`);
  console.log(`processados (otimizados${dryRun ? ", simulado" : ""}): ${processed}`);
  console.log(`pulados (já magros ou sem ganho): ${skipped}`);
  console.log(`erros: ${errors}`);
  console.log(`bytes originais (dos processados): ${bytesOriginalTotal}`);
  console.log(`bytes novos (dos processados): ${bytesNewTotal}`);
  console.log(`bytes economizados: ${bytesOriginalTotal - bytesNewTotal}`);
  if (dryRun) console.log("\nNenhuma gravação foi feita (dry-run). Rode com --execute para otimizar de verdade.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
