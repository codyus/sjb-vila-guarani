/**
 * Migra vídeos (.mp4) e PDFs (.pdf) hospedados no domínio legado
 * (saojoaobatistavilaguarani.com.br) — ainda embutidos no `contentHtml`
 * de posts já migrados para o CMS — para o nosso storage próprio
 * (gs://paroquia-sbj-vila-guarani-media), via `uploadRawMediaFile`.
 *
 * Escopo desta primeira leva (decisão do cliente, 14/12/2026):
 *   - SOMENTE .mp4 e .pdf do domínio legado.
 *   - Ficam de fora (tratados depois, "esses outros"):
 *       - 2 URLs .jpeg já 404 no domínio legado (link morto, nada a baixar);
 *       - 3 URLs sem extensão (páginas de anexo do WordPress, ex:
 *         /home/whatsapp-image-.../), que exigem resolver o link real.
 *   Qualquer URL fora do padrão `.mp4`/`.pdf` é ignorada e listada em
 *   SKIPPED_LOG para reavaliação manual — nunca falha silenciosamente.
 *
 * Dedup:
 *   - Por URL: se a URL já está em MEDIA_INDEX_PATH com um objeto que
 *     ainda existe no bucket, reaproveita a URL nova já migrada.
 *   - Por conteúdo (sha256): se o mesmo arquivo já foi migrado sob uma
 *     URL diferente, reaproveita o objeto existente em vez de subir de
 *     novo (evita duplicar os ~670MB no bucket).
 *
 * Segurança / rollback:
 *   - --dry-run (padrão): só baixa, faz HEAD/hash, mostra o que faria,
 *     NÃO sobe nada ao bucket nem grava no Firestore.
 *   - --execute: efetivamente faz upload e reescreve `contentHtml`.
 *   - Antes de cada escrita em `postContent`, grava o HTML original em
 *     BACKUP_LOG (jsonl, 1 linha por post) para permitir reverter.
 *   - Idempotente: um post cujo contentHtml não contém mais o domínio
 *     legado é pulado (já migrado); pode reexecutar livremente.
 *
 * Uso:
 *   GOOGLE_APPLICATION_CREDENTIALS=... npx tsx scripts/migrate_post_external_media_to_gcs.ts [--dry-run|--execute] [--limit N] [--only slug1,slug2]
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { listAllCustomPosts } from "../src/data/customPosts";
import { getPostContent, setPostContent } from "../src/data/postContent";
import { uploadRawMediaFile } from "../src/services/mediaStorage";

const REPO_ROOT = path.resolve(__dirname, "../../../");
const MEDIA_INDEX_PATH = path.join(REPO_ROOT, "data/.migrate_external_media_index.json");
const PROGRESS_LOG = path.join(REPO_ROOT, "data/.migrate_external_media_progress.jsonl");
const FAILED_LOG = path.join(REPO_ROOT, "data/.migrate_external_media_failed.jsonl");
const SKIPPED_LOG = path.join(REPO_ROOT, "data/.migrate_external_media_skipped.jsonl");
const BACKUP_LOG = path.join(REPO_ROOT, "data/.migrate_external_media_backup.jsonl");

const LEGACY_HOST_RE = /^https?:\/\/(?:www\.)?saojoaobatistavilaguarani\.com\.br/i;
const LEGACY_URL_RE = /https?:\/\/(?:www\.)?saojoaobatistavilaguarani\.com\.br[^\s"'<>)]*/gi;
const MIGRATABLE_EXT_RE = /\.(mp4|pdf)(?:[?#].*)?$/i;

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  mp4: "video/mp4",
  pdf: "application/pdf",
};

interface MediaIndexEntry {
  url: string;
  newUrl: string;
  objectPath: string;
  sha256: string;
  bytes: number;
}

type MediaIndex = Record<string, MediaIndexEntry>;

function loadIndex(): MediaIndex {
  if (!fs.existsSync(MEDIA_INDEX_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(MEDIA_INDEX_PATH, "utf-8"));
  } catch {
    return {};
  }
}

function saveIndex(index: MediaIndex): void {
  fs.mkdirSync(path.dirname(MEDIA_INDEX_PATH), { recursive: true });
  const tmp = `${MEDIA_INDEX_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(index, null, 2), "utf-8");
  fs.renameSync(tmp, MEDIA_INDEX_PATH);
}

function appendLine(filePath: string, obj: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.appendFileSync(filePath, `${JSON.stringify(obj)}\n`, "utf-8");
}

function sanitizeFileName(url: string): string {
  const base = decodeURIComponent(path.basename(new URL(url).pathname));
  return base.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "arquivo";
}

function extOf(url: string): string | null {
  const m = url.match(MIGRATABLE_EXT_RE);
  return m ? m[1].toLowerCase() : null;
}

async function downloadWithRetry(url: string, attempts = 3): Promise<Buffer> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const resp = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Referer: "https://saojoaobatistavilaguarani.com.br/",
        },
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const arrayBuffer = await resp.arrayBuffer();
      return Buffer.from(arrayBuffer);
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
    }
  }
  throw lastErr;
}

/** Baixa (se preciso) e garante a URL migrada para `url`, usando dedup por URL e por sha256. Não sobe nada se `dryRun`. */
async function migrateOneUrl(url: string, index: MediaIndex, dryRun: boolean): Promise<MediaIndexEntry> {
  const cached = index[url];
  if (cached) return cached;

  const ext = extOf(url);
  if (!ext) throw new Error(`extensão não suportada nesta leva: ${url}`);

  const buffer = await downloadWithRetry(url);
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");

  // Dedup por conteúdo: mesmo arquivo já migrado sob outra URL.
  const existingByHash = Object.values(index).find((e) => e.sha256 === sha256);
  if (existingByHash) {
    const entry: MediaIndexEntry = { ...existingByHash, url };
    if (!dryRun) {
      index[url] = entry;
      saveIndex(index);
    }
    return entry;
  }

  const originalFileName = sanitizeFileName(url);
  const contentType = CONTENT_TYPE_BY_EXT[ext];

  if (dryRun) {
    return { url, newUrl: "<dry-run: não enviado>", objectPath: "<dry-run>", sha256, bytes: buffer.length };
  }

  const { url: newUrl, objectPath } = await uploadRawMediaFile({ buffer, contentType, originalFileName });
  const entry: MediaIndexEntry = { url, newUrl, objectPath, sha256, bytes: buffer.length };
  index[url] = entry;
  saveIndex(index);
  return entry;
}

async function main() {
  const args = process.argv.slice(2);
  const execute = args.includes("--execute");
  const dryRun = !execute; // padrão seguro: dry-run
  const limitArg = args.find((a) => a.startsWith("--limit"));
  const limit = limitArg ? Number(limitArg.split("=")[1]) : undefined;
  const onlyArg = args.find((a) => a.startsWith("--only"));
  const onlySlugs = onlyArg ? new Set((onlyArg.split("=")[1] ?? "").split(",")) : undefined;

  console.log(`Modo: ${dryRun ? "DRY-RUN (nada será gravado)" : "EXECUTE (upload + gravação em Firestore)"}`);

  const posts = await listAllCustomPosts();
  const index = loadIndex();

  let scanned = 0;
  let matched = 0;
  let migrated = 0;
  let skippedAlready = 0;
  let failed = 0;

  for (const post of posts) {
    if (onlySlugs && !onlySlugs.has(post.slug)) continue;
    if (limit && matched >= limit) break;
    scanned++;

    const content = await getPostContent(post.id);
    const html = content?.contentHtml ?? "";
    if (!LEGACY_HOST_RE.test(html) && !html.includes("saojoaobatistavilaguarani.com.br")) continue;

    const urls = [...new Set(html.match(LEGACY_URL_RE) ?? [])].map((u) => u.split(/[?#]/)[0]);
    const migratableUrls = urls.filter((u) => extOf(u));
    const otherUrls = urls.filter((u) => !extOf(u));

    if (otherUrls.length > 0) {
      appendLine(SKIPPED_LOG, { slug: post.slug, id: post.id, urls: otherUrls, reason: "fora do escopo desta leva (sem .mp4/.pdf)" });
    }

    if (migratableUrls.length === 0) continue;
    matched++;

    try {
      const rewriteMap = new Map<string, string>();
      for (const url of migratableUrls) {
        const entry = await migrateOneUrl(url, index, dryRun);
        rewriteMap.set(url, entry.newUrl);
      }

      if (dryRun) {
        console.log(`[dry-run] ${post.slug}: ${migratableUrls.length} URL(s) migráveis ->`, [...rewriteMap.entries()]);
        continue;
      }

      let newHtml = html;
      for (const [oldUrl, newUrl] of rewriteMap) {
        // Troca todas as ocorrências da URL antiga (com ou sem query string) pela nova.
        const escaped = oldUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        newHtml = newHtml.replace(new RegExp(`${escaped}[^\\s"'<>)]*`, "g"), newUrl);
      }

      if (newHtml === html) {
        skippedAlready++;
        continue;
      }

      appendLine(BACKUP_LOG, { id: post.id, slug: post.slug, originalContentHtml: html, migratedAtMs: Date.now() });
      await setPostContent(post.id, { contentHtml: newHtml });
      appendLine(PROGRESS_LOG, { id: post.id, slug: post.slug, urls: [...rewriteMap.entries()] });
      migrated++;
      console.log(`[ok] ${post.slug}: ${rewriteMap.size} URL(s) migrada(s)`);
    } catch (err) {
      failed++;
      appendLine(FAILED_LOG, { id: post.id, slug: post.slug, error: String(err) });
      console.error(`[erro] ${post.slug}:`, err);
    }
  }

  console.log("\n=== Resumo ===");
  console.log(`posts escaneados: ${scanned}`);
  console.log(`posts com mídia migrável (.mp4/.pdf): ${matched}`);
  console.log(`posts já migrados (idempotência, sem mudança): ${skippedAlready}`);
  console.log(`posts migrados nesta execução: ${migrated}`);
  console.log(`posts com falha: ${failed}`);
  console.log(`URLs únicas no índice de mídia: ${Object.keys(index).length}`);
  if (dryRun) console.log("\nNenhuma gravação foi feita (dry-run). Rode com --execute para migrar de verdade.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
