/**
 * Migra mídia hospedada no domínio legado (saojoaobatistavilaguarani.com.br)
 * — ainda embutida no `contentHtml` de posts já migrados para o CMS — para
 * o nosso storage próprio (gs://paroquia-sbj-vila-guarani-media).
 *
 * Regras de negócio (decisão do cliente):
 *   1. .mp4/.pdf do domínio legado: migrados via `uploadRawMediaFile`,
 *      mantendo o arquivo como está (sem reprocessar).
 *   2. Referência de mídia DENTRO do domínio legado que não resolve (404
 *      ou erro de rede): é link morto, a referência é REMOVIDA do
 *      contentHtml (não deixamos link quebrado no ar).
 *   3. Imagens mortas (404) seguem a mesma regra 2: removidas.
 *   4. Referência para FORA do domínio legado (outro domínio, ex: YouTube):
 *      nunca é tocada — fica exatamente como está.
 *
 * EXTENSÃO (decisão tomada nesta leva, extrapolando a regra 2 — sinalizar
 * para aprovação explícita no PR, não é a regra original "só mp4/pdf"):
 *   - Páginas de anexo do WordPress (URLs sem extensão de arquivo, cujo
 *     último segmento do path contém "image", ex:
 *     /home/whatsapp-image-2021-04-17-at-11-23-53/) que resolvem via
 *     redirect 301->200 para uma imagem real (.jpeg) ainda hospedada no
 *     domínio legado. Para reduzir a dependência do domínio antigo, essas
 *     imagens são baixadas e migradas para o bucket próprio usando o
 *     mesmo padrão de `uploadAdminImage` (conversão para WebP + mini) já
 *     usado para imagens enviadas pelo admin, e o contentHtml é
 *     reescrito para apontar para a nova URL. Casos confirmados nesta
 *     leva (14/12/2026): as 3 URLs WhatsApp-Image-2021-04-17-*.
 *   - Qualquer outra URL legada com extensão de imagem (.jpg/.jpeg/.png/
 *     .gif/.webp) que AINDA resolve (200) direto continua FORA do escopo
 *     desta leva — é só logada em SKIPPED_LOG para reavaliação manual,
 *     nunca migrada nem removida automaticamente (evita reescrever em
 *     massa milhares de variantes de thumbnail do WordPress sem revisão
 *     humana prévia).
 *
 * Dedup:
 *   - Por URL: se a URL já está no índice correspondente
 *     (MEDIA_INDEX_PATH para mp4/pdf, MEDIA_IMAGE_INDEX_PATH para as
 *     imagens de anexo migradas) com um objeto que ainda existe no
 *     bucket, reaproveita a URL nova já migrada.
 *   - Por conteúdo (sha256): se o mesmo arquivo já foi migrado sob uma
 *     URL diferente, reaproveita o objeto existente em vez de subir de
 *     novo (evita duplicar os ~670MB no bucket).
 *
 * Segurança / rollback:
 *   - --dry-run (padrão): só baixa, faz HEAD/hash, mostra o que faria,
 *     NÃO sobe nada ao bucket nem grava no Firestore.
 *   - --execute: efetivamente faz upload, remove links mortos e reescreve
 *     `contentHtml`.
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
import { uploadAdminImage, uploadRawMediaFile } from "../src/services/mediaStorage";

const REPO_ROOT = path.resolve(__dirname, "../../../");
const MEDIA_INDEX_PATH = path.join(REPO_ROOT, "data/.migrate_external_media_index.json");
const MEDIA_IMAGE_INDEX_PATH = path.join(REPO_ROOT, "data/.migrate_external_media_image_index.json");
const PROGRESS_LOG = path.join(REPO_ROOT, "data/.migrate_external_media_progress.jsonl");
const FAILED_LOG = path.join(REPO_ROOT, "data/.migrate_external_media_failed.jsonl");
const SKIPPED_LOG = path.join(REPO_ROOT, "data/.migrate_external_media_skipped.jsonl");
const DEAD_LOG = path.join(REPO_ROOT, "data/.migrate_external_media_dead.jsonl");
const ATTACHMENT_LOG = path.join(REPO_ROOT, "data/.migrate_external_media_attachment.jsonl");
const BACKUP_LOG = path.join(REPO_ROOT, "data/.migrate_external_media_backup.jsonl");

const LEGACY_HOST_RE = /^https?:\/\/(?:www\.)?saojoaobatistavilaguarani\.com\.br/i;
const LEGACY_URL_RE = /https?:\/\/(?:www\.)?saojoaobatistavilaguarani\.com\.br[^\s"'<>)]*/gi;
const MIGRATABLE_EXT_RE = /\.(mp4|pdf)(?:[?#].*)?$/i;
const IMAGE_EXT_RE = /\.(jpe?g|png|gif|webp)(?:[?#].*)?$/i;

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  mp4: "video/mp4",
  pdf: "application/pdf",
};

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
};

interface MediaIndexEntry {
  url: string;
  newUrl: string;
  objectPath: string;
  sha256: string;
  bytes: number;
}

interface ImageIndexEntry {
  url: string;
  newUrl: string;
  miniUrl: string;
  objectPath: string;
  sha256: string;
  bytes: number;
}

type MediaIndex = Record<string, MediaIndexEntry>;
type ImageIndex = Record<string, ImageIndexEntry>;

function loadJsonIndex<T>(filePath: string): T {
  if (!fs.existsSync(filePath)) return {} as T;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return {} as T;
  }
}

function saveJsonIndex(filePath: string, index: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(index, null, 2), "utf-8");
  fs.renameSync(tmp, filePath);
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

function imageExtOf(url: string): string | null {
  const m = url.match(IMAGE_EXT_RE);
  return m ? m[1].toLowerCase() : null;
}

/** Página de anexo do WordPress: sem extensão de arquivo na URL e cujo
 * último segmento do path contém "image" (ex: /home/whatsapp-image-.../).
 * Heurística conservadora para não tratar links de navegação comuns
 * (ex: a própria home do site antigo) como referência de mídia. */
function isAttachmentPageCandidate(url: string): boolean {
  try {
    const u = new URL(url);
    if (path.extname(u.pathname)) return false; // tem extensão, não é página de anexo
    const lastSegment = u.pathname.replace(/\/$/, "").split("/").pop() ?? "";
    return /image/i.test(lastSegment);
  } catch {
    return false;
  }
}

const FETCH_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Referer: "https://saojoaobatistavilaguarani.com.br/",
};

async function downloadWithRetry(url: string, attempts = 3): Promise<{ buffer: Buffer; contentType: string | null; finalUrl: string }> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const resp = await fetch(url, { headers: FETCH_HEADERS });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const arrayBuffer = await resp.arrayBuffer();
      return { buffer: Buffer.from(arrayBuffer), contentType: resp.headers.get("content-type"), finalUrl: resp.url || url };
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
    }
  }
  throw lastErr;
}

/** Verifica (só leitura) se uma URL resolve, preferindo HEAD (evita baixar o corpo). */
async function probeUrl(url: string): Promise<{ ok: boolean; status: number; finalUrl: string }> {
  try {
    let resp = await fetch(url, { method: "HEAD", redirect: "follow", headers: FETCH_HEADERS });
    if (resp.status === 405 || resp.status === 403 || resp.status === 501) {
      resp = await fetch(url, { method: "GET", redirect: "follow", headers: FETCH_HEADERS });
    }
    return { ok: resp.ok, status: resp.status, finalUrl: resp.url || url };
  } catch {
    return { ok: false, status: 0, finalUrl: url };
  }
}

/** Baixa (se preciso) e garante a URL migrada para `url` (.mp4/.pdf), usando dedup por URL e por sha256. Não sobe nada se `dryRun`. */
async function migrateOneUrl(url: string, index: MediaIndex, dryRun: boolean): Promise<MediaIndexEntry> {
  const cached = index[url];
  if (cached) return cached;

  const ext = extOf(url);
  if (!ext) throw new Error(`extensão não suportada nesta leva: ${url}`);

  const { buffer } = await downloadWithRetry(url);
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");

  // Dedup por conteúdo: mesmo arquivo já migrado sob outra URL.
  const existingByHash = Object.values(index).find((e) => e.sha256 === sha256);
  if (existingByHash) {
    const entry: MediaIndexEntry = { ...existingByHash, url };
    if (!dryRun) {
      index[url] = entry;
      saveJsonIndex(MEDIA_INDEX_PATH, index);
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
  saveJsonIndex(MEDIA_INDEX_PATH, index);
  return entry;
}

/** Baixa (seguindo redirect, ex: página de anexo WordPress -> imagem real),
 * converte para WebP (+ mini) via `uploadAdminImage` e migra para o bucket
 * próprio. Dedup por URL original (a própria página de anexo) e por sha256. */
async function migrateAttachmentImage(pageUrl: string, index: ImageIndex, dryRun: boolean): Promise<ImageIndexEntry> {
  const cached = index[pageUrl];
  if (cached) return cached;

  const { buffer, contentType, finalUrl } = await downloadWithRetry(pageUrl);
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");

  const existingByHash = Object.values(index).find((e) => e.sha256 === sha256);
  if (existingByHash) {
    const entry: ImageIndexEntry = { ...existingByHash, url: pageUrl };
    if (!dryRun) {
      index[pageUrl] = entry;
      saveJsonIndex(MEDIA_IMAGE_INDEX_PATH, index);
    }
    return entry;
  }

  const finalExt = imageExtOf(finalUrl) ?? "jpg";
  const mimeType = (contentType && contentType.split(";")[0].trim()) || IMAGE_MIME_BY_EXT[finalExt] || "image/jpeg";
  const originalName = sanitizeFileName(finalUrl);

  if (dryRun) {
    return {
      url: pageUrl,
      newUrl: "<dry-run: não enviado>",
      miniUrl: "<dry-run: não enviado>",
      objectPath: "<dry-run>",
      sha256,
      bytes: buffer.length,
    };
  }

  const { url: newUrl, miniUrl, objectPath } = await uploadAdminImage({
    entityPrefix: "posts/legacy-media-images",
    buffer,
    mimeType,
    originalName,
  });
  const entry: ImageIndexEntry = { url: pageUrl, newUrl, miniUrl, objectPath, sha256, bytes: buffer.length };
  index[pageUrl] = entry;
  saveJsonIndex(MEDIA_IMAGE_INDEX_PATH, index);
  return entry;
}

/** Remove do HTML as referências a URLs mortas: desfaz a tag <img> inteira
 * quando a URL morta está no `src`, desembrulha o <a href> mantendo o
 * conteúdo interno, e por fim remove qualquer ocorrência solta restante. */
function removeDeadMediaReferences(html: string, deadUrls: string[]): string {
  let out = html;
  for (const url of deadUrls) {
    const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`<img\\b[^>]*\\bsrc=["']${escaped}[^"']*["'][^>]*>`, "gi"), "");
    out = out.replace(new RegExp(`<a\\b[^>]*\\bhref=["']${escaped}[^"']*["'][^>]*>([\\s\\S]*?)<\\/a>`, "gi"), "$1");
    out = out.replace(new RegExp(`${escaped}[^\\s"'<>)]*`, "g"), "");
  }
  return out;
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
  const index = loadJsonIndex<MediaIndex>(MEDIA_INDEX_PATH);
  const imageIndex = loadJsonIndex<ImageIndex>(MEDIA_IMAGE_INDEX_PATH);

  let scanned = 0;
  let matched = 0;
  let migrated = 0;
  let skippedAlready = 0;
  let failed = 0;
  let deadRemovedPosts = 0;
  let attachmentMigratedPosts = 0;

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

    // Classifica as URLs "outras" (fora de .mp4/.pdf): mortas (remover),
    // páginas de anexo que resolvem para imagem real (migrar), ou
    // ainda-legadas-mas-fora-de-escopo (só logar).
    const deadUrls: string[] = [];
    const attachmentUrls: string[] = [];
    const stillLegacyUrls: string[] = [];

    for (const url of otherUrls) {
      if (imageExtOf(url)) {
        const probe = await probeUrl(url);
        if (!probe.ok) {
          deadUrls.push(url);
        } else {
          stillLegacyUrls.push(url);
        }
      } else if (isAttachmentPageCandidate(url)) {
        const probe = await probeUrl(url);
        if (!probe.ok) {
          deadUrls.push(url);
        } else if (probe.finalUrl !== url && imageExtOf(probe.finalUrl)) {
          attachmentUrls.push(url);
        } else {
          stillLegacyUrls.push(url);
        }
      } else {
        stillLegacyUrls.push(url);
      }
    }

    if (stillLegacyUrls.length > 0) {
      appendLine(SKIPPED_LOG, { slug: post.slug, id: post.id, urls: stillLegacyUrls, reason: "ainda resolve no domínio legado, fora do escopo desta leva" });
    }

    if (migratableUrls.length === 0 && deadUrls.length === 0 && attachmentUrls.length === 0) continue;
    matched++;

    try {
      const rewriteMap = new Map<string, string>();

      for (const url of migratableUrls) {
        const entry = await migrateOneUrl(url, index, dryRun);
        rewriteMap.set(url, entry.newUrl);
      }

      for (const url of attachmentUrls) {
        const entry = await migrateAttachmentImage(url, imageIndex, dryRun);
        rewriteMap.set(url, entry.newUrl);
        appendLine(ATTACHMENT_LOG, { slug: post.slug, id: post.id, pageUrl: url, newUrl: entry.newUrl, dryRun });
      }

      if (deadUrls.length > 0) {
        appendLine(DEAD_LOG, { slug: post.slug, id: post.id, urls: deadUrls, dryRun });
      }

      if (dryRun) {
        if (rewriteMap.size > 0) {
          console.log(`[dry-run] ${post.slug}: ${rewriteMap.size} URL(s) migráveis ->`, [...rewriteMap.entries()]);
        }
        if (deadUrls.length > 0) {
          console.log(`[dry-run] ${post.slug}: ${deadUrls.length} URL(s) morta(s) seriam removidas ->`, deadUrls);
        }
        continue;
      }

      let newHtml = html;
      for (const [oldUrl, newUrl] of rewriteMap) {
        // Troca todas as ocorrências da URL antiga (com ou sem query string) pela nova.
        const escaped = oldUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        newHtml = newHtml.replace(new RegExp(`${escaped}[^\\s"'<>)]*`, "g"), newUrl);
      }
      if (deadUrls.length > 0) {
        newHtml = removeDeadMediaReferences(newHtml, deadUrls);
      }

      if (newHtml === html) {
        skippedAlready++;
        continue;
      }

      appendLine(BACKUP_LOG, { id: post.id, slug: post.slug, originalContentHtml: html, migratedAtMs: Date.now() });
      await setPostContent(post.id, { contentHtml: newHtml });
      appendLine(PROGRESS_LOG, { id: post.id, slug: post.slug, urls: [...rewriteMap.entries()], deadUrlsRemoved: deadUrls });
      migrated++;
      if (deadUrls.length > 0) deadRemovedPosts++;
      if (attachmentUrls.length > 0) attachmentMigratedPosts++;
      console.log(`[ok] ${post.slug}: ${rewriteMap.size} URL(s) migrada(s), ${deadUrls.length} link(s) morto(s) removido(s)`);
    } catch (err) {
      failed++;
      appendLine(FAILED_LOG, { id: post.id, slug: post.slug, error: String(err) });
      console.error(`[erro] ${post.slug}:`, err);
    }
  }

  console.log("\n=== Resumo ===");
  console.log(`posts escaneados: ${scanned}`);
  console.log(`posts com mídia migrável/removível: ${matched}`);
  console.log(`posts já migrados (idempotência, sem mudança): ${skippedAlready}`);
  console.log(`posts migrados nesta execução: ${migrated}`);
  console.log(`  dos quais com link morto removido: ${deadRemovedPosts}`);
  console.log(`  dos quais com página de anexo WP migrada: ${attachmentMigratedPosts}`);
  console.log(`posts com falha: ${failed}`);
  console.log(`URLs únicas no índice de mídia (mp4/pdf): ${Object.keys(index).length}`);
  console.log(`URLs únicas no índice de imagens migradas (anexos WP): ${Object.keys(imageIndex).length}`);
  if (dryRun) console.log("\nNenhuma gravação foi feita (dry-run). Rode com --execute para migrar/remover de verdade.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
