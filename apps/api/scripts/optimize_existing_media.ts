/**
 * Backfill de otimização das imagens já existentes no bucket público de
 * mídia (gs://paroquia-sbj-vila-guarani-media). Essas imagens foram
 * migradas do site antigo via scraping (raw JPEGs/PNGs grandes, sem
 * nenhuma otimização) e nunca passaram pelo pipeline de upload do admin
 * (ver `src/services/mediaStorage.ts`, função `uploadAdminImage`).
 *
 * Contexto / decisão (issue #154): o otimizador nativo `/_next/image` do
 * Next.js é desabilitado por design em produção no Firebase App Hosting,
 * então a estratégia adotada é pré-otimizar as imagens antes de servi-las
 * (opção 2 da issue). Uploads novos já são cobertos por `uploadAdminImage`
 * (converte para WebP + gera versão "mini"). Este script cobre o histórico.
 *
 * Regra crítica: o objeto é SOBRESCRITO no MESMO `objectPath` (mesmo nome,
 * mesma extensão) — a URL pública não muda. Isso é intencional: nenhuma
 * referência em Firestore/código precisa ser atualizada.
 *
 * O que faz:
 *   - Lista todos os objetos do bucket.
 *   - Pula .gif (preserva animação) e .webp (já passou pelo pipeline novo).
 *   - Para jpg/jpeg/png: baixa, lê metadata via sharp, pula se já está
 *     abaixo do limite (largura <= 1920px E tamanho < 300KB — já "magro",
 *     não vale reprocessar).
 *   - Senão: redimensiona (largura máxima 1920px, `withoutEnlargement`,
 *     mantém aspect ratio) e recomprime (jpeg quality 80 / png
 *     compressionLevel 9), mantendo o MESMO formato/extensão original.
 *   - Só sobrescreve se o resultado for de fato menor; senão pula.
 *   - Roda em lotes (concorrência limitada) com pequeno delay entre lotes.
 *   - Antes de qualquer escrita, registra um manifesto de auditoria em
 *     /tmp/media-backfill-manifest.json (objectPath, tamanho original,
 *     tamanho novo, largura original, largura nova).
 *
 * Uso:
 *   npx tsx scripts/optimize_existing_media.ts --dry-run   (padrão, não escreve nada)
 *   npx tsx scripts/optimize_existing_media.ts --execute    (processa e sobrescreve de verdade)
 *   npx tsx scripts/optimize_existing_media.ts --execute --limit 50   (limita quantidade, para teste)
 *
 * Autenticação: usa Application Default Credentials (ADC) do
 * `@google-cloud/storage`. Se ADC não estiver configurado localmente, usa
 * como fallback um `OAuth2Client` com `refreshHandler` que chama
 * `gcloud auth print-access-token` (credenciais da conta já logada no
 * `gcloud` desta máquina) — útil para rodar localmente sem depender de
 * `gcloud auth application-default login` (que exige browser interativo).
 */
import { execFileSync } from "child_process";
import * as fs from "fs";
import { OAuth2Client } from "google-auth-library";
import { Storage } from "@google-cloud/storage";
import sharp from "sharp";

const BUCKET_NAME = process.env.MEDIA_BUCKET_NAME ?? "paroquia-sbj-vila-guarani-media";
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID ?? "paroquia-sbj-vila-guarani";

const MAX_WIDTH = 1920;
const SKIP_IF_UNDER_BYTES = 300 * 1024; // 300KB
const BATCH_SIZE = 10;
const BATCH_DELAY_MS = 300;

const MANIFEST_PATH = "/tmp/media-backfill-manifest.json";

const JPEG_QUALITY = 80;
const PNG_COMPRESSION_LEVEL = 9;

function parseArgs() {
  const args = process.argv.slice(2);
  const execute = args.includes("--execute");
  const limitArg = args.find((a) => a.startsWith("--limit"));
  let limit: number | undefined;
  if (limitArg) {
    const eqIdx = limitArg.indexOf("=");
    const value = eqIdx >= 0 ? limitArg.slice(eqIdx + 1) : args[args.indexOf(limitArg) + 1];
    limit = value ? Number(value) : undefined;
  }
  return { execute, dryRun: !execute, limit };
}

/**
 * Cria o Storage client. Tenta ADC primeiro (comportamento padrão da lib);
 * se não houver ADC configurado, cai para um OAuth2Client cujo token é
 * obtido via `gcloud auth print-access-token` (conta já logada no gcloud
 * local), renovando a cada chamada através de `refreshHandler`.
 */
function buildStorageClient(): Storage {
  const hasExplicitCreds =
    !!process.env.GOOGLE_APPLICATION_CREDENTIALS || !!process.env.GCLOUD_PROJECT_ADC;
  if (hasExplicitCreds) {
    return new Storage({ projectId: PROJECT_ID });
  }

  try {
    // Testa se ADC "de verdade" está disponível sem precisar de fallback.
    execFileSync("gcloud", ["auth", "application-default", "print-access-token"], {
      stdio: "ignore",
    });
    return new Storage({ projectId: PROJECT_ID });
  } catch {
    console.log(
      "[auth] ADC não configurado localmente — usando fallback via `gcloud auth print-access-token`."
    );
    const authClient = new OAuth2Client();
    authClient.refreshHandler = async () => {
      const token = execFileSync("gcloud", ["auth", "print-access-token"]).toString().trim();
      return { access_token: token, expiry_date: Date.now() + 50 * 60 * 1000 };
    };
    return new Storage({ projectId: PROJECT_ID, authClient: authClient as unknown as any });
  }
}

type ManifestEntry = {
  objectPath: string;
  originalBytes: number;
  newBytes: number;
  originalWidth: number | null;
  newWidth: number | null;
  processedAt: string;
};

function appendManifest(entry: ManifestEntry) {
  let current: ManifestEntry[] = [];
  if (fs.existsSync(MANIFEST_PATH)) {
    try {
      current = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
    } catch {
      current = [];
    }
  }
  current.push(entry);
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(current, null, 2));
}

function isCandidateImage(name: string): "jpeg" | "png" | null {
  const lower = name.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "jpeg";
  if (lower.endsWith(".png")) return "png";
  return null;
}

async function processOne(
  storage: Storage,
  objectName: string,
  size: number,
  dryRun: boolean
): Promise<{ status: "processed" | "skipped" | "error"; originalBytes: number; newBytes: number }> {
  const kind = isCandidateImage(objectName);
  if (!kind) return { status: "skipped", originalBytes: size, newBytes: size };

  const bucket = storage.bucket(BUCKET_NAME);
  const file = bucket.file(objectName);

  try {
    const [buffer] = await file.download();
    const metadata = await sharp(buffer).metadata();
    const width = metadata.width ?? null;

    const alreadySmall = size < SKIP_IF_UNDER_BYTES && (width === null || width <= MAX_WIDTH);
    if (alreadySmall) {
      return { status: "skipped", originalBytes: size, newBytes: size };
    }

    let pipeline = sharp(buffer).resize({ width: MAX_WIDTH, withoutEnlargement: true });
    pipeline = kind === "jpeg" ? pipeline.jpeg({ quality: JPEG_QUALITY }) : pipeline.png({ compressionLevel: PNG_COMPRESSION_LEVEL });

    const newBuffer = await pipeline.toBuffer();
    const newMetadata = await sharp(newBuffer).metadata();

    if (newBuffer.length >= size) {
      // Reprocessar não ajudou (já era eficiente) — não sobrescreve à toa.
      return { status: "skipped", originalBytes: size, newBytes: size };
    }

    appendManifest({
      objectPath: objectName,
      originalBytes: size,
      newBytes: newBuffer.length,
      originalWidth: width,
      newWidth: newMetadata.width ?? null,
      processedAt: new Date().toISOString(),
    });

    if (!dryRun) {
      const contentType = kind === "jpeg" ? "image/jpeg" : "image/png";
      await file.save(newBuffer, {
        contentType,
        metadata: { cacheControl: "public, max-age=31536000, immutable" },
      });
    }

    return { status: "processed", originalBytes: size, newBytes: newBuffer.length };
  } catch (error) {
    console.error(`[erro] ${objectName}:`, error);
    return { status: "error", originalBytes: size, newBytes: size };
  }
}

async function main() {
  const { dryRun, limit } = parseArgs();
  console.log(
    `[start] bucket=${BUCKET_NAME} modo=${dryRun ? "DRY-RUN (nada será escrito)" : "EXECUTE (vai sobrescrever objetos)"}` +
      (limit ? ` limit=${limit}` : "")
  );

  const storage = buildStorageClient();
  const bucket = storage.bucket(BUCKET_NAME);

  // Limpa manifesto antigo no início de uma execução real para não misturar
  // auditorias de rodadas diferentes (dry-run não mexe no manifesto final).
  if (!dryRun && fs.existsSync(MANIFEST_PATH)) {
    fs.unlinkSync(MANIFEST_PATH);
  }

  const [allFiles] = await bucket.getFiles();
  let candidates = allFiles
    .map((f) => ({ name: f.name, size: Number(f.metadata.size ?? 0) }))
    .filter((f) => isCandidateImage(f.name) !== null);

  if (limit) candidates = candidates.slice(0, limit);

  console.log(`[listagem] total de objetos no bucket: ${allFiles.length}`);
  console.log(`[listagem] candidatos (jpg/jpeg/png): ${candidates.length}`);

  let processed = 0;
  let skipped = 0;
  let errors = 0;
  let bytesOriginal = 0;
  let bytesNew = 0;

  for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
    const batch = candidates.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map((c) => processOne(storage, c.name, c.size, dryRun))
    );
    for (const r of results) {
      if (r.status === "processed") {
        processed += 1;
        bytesOriginal += r.originalBytes;
        bytesNew += r.newBytes;
      } else if (r.status === "skipped") {
        skipped += 1;
      } else {
        errors += 1;
      }
    }
    console.log(
      `[progresso] ${Math.min(i + BATCH_SIZE, candidates.length)}/${candidates.length} — ` +
        `processados=${processed} pulados=${skipped} erros=${errors}`
    );
    if (i + BATCH_SIZE < candidates.length) {
      await new Promise((resolve) => setTimeout(resolve, BATCH_DELAY_MS));
    }
  }

  const savedBytes = bytesOriginal - bytesNew;
  console.log("--- RESUMO ---");
  console.log(`modo: ${dryRun ? "DRY-RUN" : "EXECUTE"}`);
  console.log(`candidatos avaliados: ${candidates.length}`);
  console.log(`processados (otimizados): ${processed}`);
  console.log(`pulados (já eram pequenos ou reprocessar não ajudou): ${skipped}`);
  console.log(`erros: ${errors}`);
  console.log(`bytes originais (apenas processados): ${bytesOriginal}`);
  console.log(`bytes novos (apenas processados): ${bytesNew}`);
  console.log(`bytes economizados: ${savedBytes}`);
  if (!dryRun) {
    console.log(`manifesto de auditoria: ${MANIFEST_PATH}`);
  }
}

main().catch((error) => {
  console.error("Falha fatal no backfill:", error);
  process.exit(1);
});
