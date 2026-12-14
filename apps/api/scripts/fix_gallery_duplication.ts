/**
 * Corrige 3 problemas residuais deixados pela migração original dos posts
 * legados de WordPress para o CMS (ver migrate_posts_to_cms.ts), identificados
 * via data/.migrate_posts_failed.jsonl e confirmados contra o Firestore de
 * produção. NÃO mexe em vídeo (.mp4) nem PDF — isso é outra fase.
 *
 * Grupo A: remove o(s) bloco(s) de galeria do WordPress residual
 *   (<style>#gallery-N{...}</style><div id='gallery-N' ...>...</div>) que
 *   ficaram no contentHtml e duplicam visualmente o carrossel novo (já
 *   renderizado a partir de `images[]`). Só remove quando TODAS as imagens
 *   dentro do bloco já constam em `images[]` do post (senão loga e pula, pra
 *   não perder imagem exclusiva da galeria antiga).
 *
 * Grupo C: corrige o atributo `data-link` de <img> dentro de galerias
 *   Gutenberg (wp-block-gallery) que ainda aponta para
 *   "...com.br/?attachment_id=NNNN" (página de anexo do site antigo que não
 *   existe mais). A migração original só reescrevia esse tipo de link quando
 *   vinha envolvido num <a href> (ver migrate_posts_to_cms.ts linhas ~171-174);
 *   esse padrão específico (atributo solto no próprio <img>) escapou da regex.
 *   Fix: repõe `data-link` apontando pra mesma URL do `src` do próprio <img>
 *   (mesmo comportamento de "abrir em tamanho maior" que a migração original
 *   já fazia nos casos que funcionaram).
 *
 * Grupo E: 4 casos específicos de referência morta ao domínio antigo que não
 *   são nem vídeo nem PDF nem fit nos padrões A/C:
 *   - celebracao-do-dia-de-nossa-senhora-aparecida, missa-das-criancas:
 *     `data-link` de <img> de galeria apontando pra página antiga
 *     (/blog-streampage/..., /missa-das-criancas/...) em vez de arquivo de
 *     mídia — não há "tamanho maior" possível, então só removemos o atributo.
 *   - preparacao-para-a-pascoa-junto-a-cfe-2021: <img> cujo `src` aponta pra
 *     uma página .html do site antigo (não é imagem de verdade) — removemos
 *     a tag inteira.
 *   - venha-fazer-parte-da-comunidade-paroquial: link de compartilhamento do
 *     Facebook (com `fbclid`) pro próprio domínio antigo — desembrulha o
 *     <a href>texto</a> deixando só o texto.
 *
 * Idempotente: se um post já não tiver o padrão, a transformação não altera
 * nada (seguro rodar de novo). Suporta --dry-run e --only=slug1,slug2 como os
 * outros scripts de scripts/.
 *
 * Uso:
 *   GOOGLE_APPLICATION_CREDENTIALS=... npx tsx scripts/fix_gallery_duplication.ts [--dry-run] [--only=slug1,slug2]
 */
import { listAllCustomPosts } from "../src/data/customPosts";
import { getPostContent, setPostContent } from "../src/data/postContent";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const onlyArg = args.find((a) => a.startsWith("--only"));
const onlySlugs = onlyArg ? new Set((onlyArg.split("=")[1] ?? "").split(",")) : undefined;

const GALLERY_BLOCK_RE =
  /\s*<style>\s*#gallery-\d+\s*\{[\s\S]*?<\/style>\s*<div\s+id=['"]gallery-\d+['"][^>]*>[\s\S]*?<\/div>/g;
const IMG_SRC_RE = /<img\b[^>]*?\ssrc=["']([^"']+)["'][^>]*>/g;
const DATA_LINK_ATTACHMENT_RE =
  /<img\b([^>]*?)\sdata-link=["']https?:\/\/(?:www\.)?saojoaobatistavilaguarani\.com\.br\/\?attachment_id=\d+["']([^>]*)>/g;

const GROUP_E_SLUGS = new Set([
  "celebracao-do-dia-de-nossa-senhora-aparecida",
  "missa-das-criancas",
  "preparacao-para-a-pascoa-junto-a-cfe-2021",
  "venha-fazer-parte-da-comunidade-paroquial",
]);

interface FixResult {
  html: string;
  groupAApplied: boolean;
  groupASkippedMismatch: boolean;
  groupCCount: number;
  groupEApplied: boolean;
}

/** Extrai a URL de `src` de cada <img> dentro de um pedaço de HTML. */
function extractImgSrcs(html: string): string[] {
  const out: string[] = [];
  const re = new RegExp(IMG_SRC_RE.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) out.push(m[1]);
  return out;
}

function fixPost(contentHtml: string, images: string[], legacySlug: string): FixResult {
  let html = contentHtml;
  let groupAApplied = false;
  let groupASkippedMismatch = false;
  let groupCCount = 0;
  let groupEApplied = false;

  const postImageSet = new Set(images);

  // --- Grupo A: remove bloco(s) de galeria WP cuja imagens já estão em images[] ---
  html = html.replace(GALLERY_BLOCK_RE, (block) => {
    const galleryImgs = extractImgSrcs(block);
    if (galleryImgs.length === 0) {
      // Bloco de galeria sem <img> (estranho, mas sem risco de perda) — remove.
      groupAApplied = true;
      return "";
    }
    const allInPost = galleryImgs.every((src) => postImageSet.has(src));
    if (allInPost) {
      groupAApplied = true;
      return "";
    }
    // Alguma imagem da galeria não está em images[] — não arrisca, mantém o bloco e loga.
    groupASkippedMismatch = true;
    return block;
  });

  // --- Grupo C: repõe data-link de <img> de galeria Gutenberg apontando pro próprio src ---
  html = html.replace(DATA_LINK_ATTACHMENT_RE, (_match, before: string, after: string) => {
    const srcMatch = /\ssrc=["']([^"']+)["']/.exec(before + after);
    if (!srcMatch) return _match; // sem src pra reapontar, não mexe.
    groupCCount += 1;
    return `<img${before} data-link="${srcMatch[1]}"${after}>`;
  });

  // --- Grupo E: 4 casos específicos, escopados por legacySlug ---
  if (GROUP_E_SLUGS.has(legacySlug)) {
    if (legacySlug === "celebracao-do-dia-de-nossa-senhora-aparecida" || legacySlug === "missa-das-criancas") {
      const before = html;
      html = html.replace(/\s+data-link=["']https?:\/\/(?:www\.)?saojoaobatistavilaguarani\.com\.br[^"']*["']/g, "");
      if (html !== before) groupEApplied = true;
    } else if (legacySlug === "preparacao-para-a-pascoa-junto-a-cfe-2021") {
      const before = html;
      html = html.replace(
        /<img[^>]*\ssrc=["']https?:\/\/(?:www\.)?saojoaobatistavilaguarani\.com\.br[^"']*\.html["'][^>]*>/g,
        ""
      );
      if (html !== before) groupEApplied = true;
    } else if (legacySlug === "venha-fazer-parte-da-comunidade-paroquial") {
      const before = html;
      html = html.replace(
        /<a\s+href=["']https?:\/\/(?:www\.)?saojoaobatistavilaguarani\.com\.br[^"']*["'][^>]*>([\s\S]*?)<\/a>/g,
        (_m, inner: string) => inner
      );
      if (html !== before) groupEApplied = true;
    }
  }

  return { html, groupAApplied, groupASkippedMismatch, groupCCount, groupEApplied };
}

async function main(): Promise<void> {
  const allPosts = await listAllCustomPosts();
  let posts = allPosts.filter((p) => !!p.legacySlug);
  if (onlySlugs) posts = posts.filter((p) => p.legacySlug && onlySlugs.has(p.legacySlug));

  console.log(`Verificando ${posts.length} posts com legacySlug${dryRun ? " (DRY RUN)" : ""}...`);

  let groupACount = 0;
  let groupASkipCount = 0;
  let groupCPostCount = 0;
  let groupCOccurrences = 0;
  let groupECount = 0;
  let unchanged = 0;

  for (const post of posts) {
    const slug = post.legacySlug!;
    const content = await getPostContent(`custom-${post.id}`);
    const originalHtml = content?.contentHtml ?? "";
    if (!originalHtml) {
      unchanged += 1;
      continue;
    }

    const result = fixPost(originalHtml, post.images ?? [], slug);

    if (result.groupASkippedMismatch) {
      groupASkipCount += 1;
      console.log(`  [grupo A] PULADO (imagem da galeria não está em images[]): ${slug}`);
    }
    if (result.groupAApplied) groupACount += 1;
    if (result.groupCCount > 0) {
      groupCPostCount += 1;
      groupCOccurrences += result.groupCCount;
    }
    if (result.groupEApplied) groupECount += 1;

    if (result.html === originalHtml) {
      unchanged += 1;
      continue;
    }

    console.log(
      `  [${slug}] A=${result.groupAApplied} C=${result.groupCCount} E=${result.groupEApplied} (${originalHtml.length} -> ${result.html.length} chars)`
    );

    if (!dryRun) {
      await setPostContent(`custom-${post.id}`, { contentHtml: result.html });
    }
  }

  console.log("\n=== RESUMO ===");
  console.log(`Grupo A (bloco de galeria removido): ${groupACount} posts`);
  console.log(`Grupo A (pulado por mismatch de imagem): ${groupASkipCount} posts`);
  console.log(`Grupo C (data-link attachment_id corrigido): ${groupCPostCount} posts / ${groupCOccurrences} ocorrências`);
  console.log(`Grupo E (fix específico aplicado): ${groupECount} posts`);
  console.log(`Sem alteração: ${unchanged} posts`);
  console.log(dryRun ? "\n(DRY RUN — nada foi gravado no Firestore)" : "\nAlterações gravadas no Firestore.");
}

main().catch((err) => {
  console.error("Falha fatal:", err);
  process.exit(1);
});
