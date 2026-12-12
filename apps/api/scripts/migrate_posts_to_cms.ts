/**
 * Migra os posts de "Acontece na Paróquia" extraídos da API pública do
 * WordPress (data/blog_posts_api.json, 605 posts) para o CMS (Firestore
 * customPosts/postContent), com as imagens tratadas pelo pipeline padrão
 * do admin (uploadAdminImage -> WebP full+mini no bucket de mídia).
 *
 * NÃO migra eventos ("/evento/*") — por decisão explícita do cliente,
 * eventos ficam de fora desta etapa (ver data/eventos_para_revisao.md).
 *
 * Idempotente: usa `legacySlug` (slug original do WP) para pular posts já
 * migrados em execuções anteriores — pode ser interrompido e reexecutado
 * livremente. Checkpoint/log de falhas em arquivos locais (não versionados)
 * para dar visibilidade sem precisar reprocessar tudo a cada erro pontual.
 *
 * Uso:
 *   GOOGLE_APPLICATION_CREDENTIALS=... npx tsx scripts/migrate_posts_to_cms.ts [--limit N] [--dry-run]
 */
import fs from "fs";
import path from "path";
import { decode } from "html-entities";
import { createMigratedCustomPost, findCustomPostByLegacySlug } from "../src/data/customPosts";
import { setPostContent } from "../src/data/postContent";
import { uploadAdminImage } from "../src/services/mediaStorage";

const REPO_ROOT = path.resolve(__dirname, "../../../");
const INPUT_PATH = path.join(REPO_ROOT, "data/blog_posts_api.json");
const PROGRESS_LOG = path.join(REPO_ROOT, "data/.migrate_posts_progress.jsonl");
const FAILED_LOG = path.join(REPO_ROOT, "data/.migrate_posts_failed.jsonl");

interface ApiImage {
  url: string;
  fullUrl: string;
}

interface ApiPost {
  id: string;
  slug: string;
  sourceUrl: string;
  title: string;
  dateISO: string;
  author?: string;
  categories: string[];
  contentHtml: string;
  contentText: string;
  images: ApiImage[];
  featuredImage?: { url: string } | null;
}

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const limitArg = args.find((a) => a.startsWith("--limit"));
const limit = limitArg ? Number(limitArg.split("=")[1] ?? args[args.indexOf(limitArg) + 1]) : undefined;
const onlyArg = args.find((a) => a.startsWith("--only"));
const onlySlugs = onlyArg ? new Set((onlyArg.split("=")[1] ?? "").split(",")) : undefined;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function appendLine(filePath: string, obj: unknown): void {
  fs.appendFileSync(filePath, JSON.stringify(obj) + "\n", "utf-8");
}

/** Remove sufixo de tamanho do WP (ex: "-150x150") para casar qualquer variante da mesma imagem. */
function baseNameWithoutSize(url: string): string {
  return url.replace(/-\d+x\d+(\.[a-zA-Z]+)$/, "$1");
}

/** Remove o protocolo (http/https) pra casar as duas variantes que o WP mistura no mesmo post. */
function stripProtocol(url: string): string {
  return url.replace(/^https?:\/\//, "");
}

function guessMimeType(url: string): string {
  const ext = path.extname(url).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return "image/jpeg";
}

/** Download com retry/backoff — o domínio de origem tem um WAF que às vezes devolve 404 passageiro. */
async function downloadWithRetry(url: string, maxAttempts = 6): Promise<Buffer | null> {
  let delay = 2000;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; SJBMigrationBot/1.0)" } });
      if (res.ok) {
        const arrayBuffer = await res.arrayBuffer();
        return Buffer.from(arrayBuffer);
      }
      console.log(`    [img] HTTP ${res.status} em ${url} (tentativa ${attempt}/${maxAttempts})`);
    } catch (err) {
      console.log(`    [img] erro de rede em ${url} (tentativa ${attempt}/${maxAttempts}): ${(err as Error).message}`);
    }
    if (attempt < maxAttempts) {
      await sleep(delay);
      delay = Math.min(delay * 1.8, 60_000);
    }
  }
  return null;
}

async function throttle(): Promise<void> {
  await sleep(600 + Math.random() * 800);
}

async function migratePost(post: ApiPost): Promise<"migrated" | "skipped" | "failed"> {
  const existing = await findCustomPostByLegacySlug(post.slug);
  if (existing) {
    return "skipped";
  }

  // Dedup de imagens por fullUrl (featuredImage normalmente repete images[0]).
  const uniqueByFullUrl = new Map<string, ApiImage>();
  for (const img of post.images) {
    if (!uniqueByFullUrl.has(img.fullUrl)) uniqueByFullUrl.set(img.fullUrl, img);
  }
  const uniqueImages = [...uniqueByFullUrl.values()];

  if (dryRun) {
    console.log(`  [dry-run] migraria "${post.title}" com ${uniqueImages.length} imagens`);
    return "migrated";
  }

  // old url (sem sufixo de tamanho) -> nova url webp full, para reescrever o contentHtml.
  const urlRewrite = new Map<string, string>();
  const newGalleryUrls: string[] = [];
  let failedImages = 0;

  for (const img of uniqueImages) {
    const buffer = await downloadWithRetry(img.fullUrl);
    await throttle();
    if (!buffer) {
      failedImages += 1;
      console.log(`    [img] FALHOU definitivamente: ${img.fullUrl}`);
      continue;
    }
    try {
      const { url } = await uploadAdminImage({
        entityPrefix: "posts",
        buffer,
        mimeType: guessMimeType(img.fullUrl),
        originalName: path.basename(img.fullUrl),
      });
      urlRewrite.set(stripProtocol(baseNameWithoutSize(img.fullUrl)), url);
      newGalleryUrls.push(url);
    } catch (err) {
      failedImages += 1;
      console.log(`    [img] erro no upload de ${img.fullUrl}: ${(err as Error).message}`);
    }
  }

  if (uniqueImages.length > 0 && newGalleryUrls.length === 0) {
    appendLine(FAILED_LOG, { slug: post.slug, reason: "todas as imagens falharam (link externo morto) - migrado sem imagem", imageCount: uniqueImages.length });
    // Segue sem imagem em vez de pular o post inteiro — a imagem única era um
    // link externo (ex.: elo7.com.br) já fora do ar, não uma falha nossa; o
    // conteúdo textual do post ainda é válido e deve ser importado.
  }

  let contentHtml = post.contentHtml;
  for (const [oldBase, newUrl] of urlRewrite) {
    // Substitui qualquer variante de tamanho/protocolo da mesma imagem original pela nova URL webp.
    const escaped = oldBase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\.([a-zA-Z]+)$/, "(-\\d+x\\d+)?\\.$1");
    contentHtml = contentHtml.replace(new RegExp(`https?:\\/\\/${escaped}`, "g"), newUrl);
  }
  // Galerias do WP envolvem cada thumbnail num <a href="...pagina-do-anexo/">
  // que aponta pra uma página de anexo (não um arquivo de imagem) no site
  // antigo. Como essa página não existirá mais, aponta o link para a
  // própria imagem nova (mesmo comportamento de "abrir em tamanho maior").
  contentHtml = contentHtml.replace(
    /<a\s+href=['"]https?:\/\/(www\.)?saojoaobatistavilaguarani\.com\.br\/[^'"]*['"]([^>]*)>(\s*<img[^>]+src="([^"]+)"[^>]*\/?>)/g,
    (_match, _www: string, attrs: string, imgTag: string, newSrc: string) => `<a href="${newSrc}"${attrs}>${imgTag}`
  );
  // Qualquer referência remanescente ao domínio antigo (texto solto, links
  // de anexo sem imagem correspondente etc.) é logada para revisão manual
  // em vez de ser deixada silenciosamente — evita link morto não detectado.
  const leftoverRefs = contentHtml.match(/https?:\/\/(www\.)?saojoaobatistavilaguarani\.com\.br[^\s"')]*/g);
  if (leftoverRefs && leftoverRefs.length > 0) {
    appendLine(FAILED_LOG, { slug: post.slug, reason: "referencias ao dominio antigo restantes no contentHtml", leftoverRefs });
  }

  const featuredRewritten = post.featuredImage
    ? urlRewrite.get(stripProtocol(baseNameWithoutSize(post.featuredImage.url)))
    : undefined;
  const coverImage = featuredRewritten ?? newGalleryUrls[0] ?? null;

  const created = await createMigratedCustomPost({
    slug: post.slug,
    title: decode(post.title),
    dateText: new Date(post.dateISO).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }),
    dateISO: post.dateISO,
    author: post.author ? decode(post.author) : undefined,
    image: coverImage,
    images: newGalleryUrls,
    legacySlug: post.slug,
  });

  await setPostContent(`custom-${created.id}`, { contentHtml });

  appendLine(PROGRESS_LOG, {
    slug: post.slug,
    newId: created.id,
    images: newGalleryUrls.length,
    failedImages,
    ts: new Date().toISOString(),
  });

  if (failedImages > 0) {
    appendLine(FAILED_LOG, { slug: post.slug, reason: "algumas imagens falharam", failedImages, totalImages: uniqueImages.length });
  }

  return "migrated";
}

async function main(): Promise<void> {
  const allPosts: ApiPost[] = JSON.parse(fs.readFileSync(INPUT_PATH, "utf-8")).acontecenaParoquia;
  let posts = limit ? allPosts.slice(0, limit) : allPosts;
  if (onlySlugs) posts = posts.filter((p) => onlySlugs.has(p.slug));
  console.log(`Migrando ${posts.length} de ${allPosts.length} posts${dryRun ? " (DRY RUN)" : ""}...`);

  let migrated = 0;
  let skipped = 0;
  let failed = 0;

  for (let i = 0; i < posts.length; i++) {
    const post = posts[i];
    console.log(`[${i + 1}/${posts.length}] ${post.slug}`);
    try {
      const result = await migratePost(post);
      if (result === "migrated") migrated += 1;
      else if (result === "skipped") skipped += 1;
      else failed += 1;
    } catch (err) {
      failed += 1;
      console.error(`  ERRO inesperado em ${post.slug}:`, err);
      appendLine(FAILED_LOG, { slug: post.slug, reason: "erro inesperado", error: (err as Error).message });
    }
  }

  console.log(`\nFIM. migrados=${migrated} pulados(já existiam)=${skipped} falharam=${failed}`);
}

main().catch((err) => {
  console.error("Falha fatal na migração:", err);
  process.exit(1);
});
