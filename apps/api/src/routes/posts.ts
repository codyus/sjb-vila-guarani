import { Router } from "express";
import { getBlogPostBySlug, getBlogPosts } from "../data/repository";
import { getAllPostMeta, getPostMeta } from "../data/postMeta";
import { getPostContent } from "../data/postContent";
import { listAllCustomPosts, resolveSlugRedirect } from "../data/customPosts";
import { plainTextToPostHtml } from "../services/postHtml";
import { toMediaUrl, toMediaUrls } from "../utils/mediaUrl";
import { formatLegacyDate, toRelativeText } from "../utils/dateFormat";

const router = Router();

interface PostSummary {
  id: string;
  slug: string;
  title: string;
  dateText: string;
  dateRelative: string | null;
  dateISO: string | null;
  excerpt: string;
  summary: string | null;
  image: string | null;
}

function legacyToSummary(
  p: ReturnType<typeof getBlogPosts>[number],
  summary: string | null
): PostSummary {
  const { dateText, dateRelative, dateISO } = formatLegacyDate(p.dateText);
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    dateText,
    dateRelative,
    dateISO,
    excerpt: p.contentText.slice(0, 220).trim(),
    summary,
    image: toMediaUrl(p.featuredImage?.localPath) ?? toMediaUrls(p.images.map((i) => i.localPath ?? "")).at(0) ?? null,
  };
}

/** Posts criados pelo admin (não vêm do scraping) convertidos para o mesmo formato público. */
async function customToSummary(
  p: Awaited<ReturnType<typeof listAllCustomPosts>>[number],
  summary: string | null
): Promise<PostSummary> {
  const content = await getPostContent(`custom-${p.id}`);
  // Bug anterior: dateRelative repetia o mesmo texto de dateText (mostrava
  // "18 de novembro de 2026 · 18 de novembro de 2026" nos cards). Devia ser
  // a versão relativa ("há 3 anos"), igual ao que já acontece nos posts
  // legados via formatLegacyDate/toRelativeText — corrigido 12/12/2026.
  const parsedDate = new Date(p.dateISO);
  const dateRelative = Number.isNaN(parsedDate.getTime()) ? null : toRelativeText(parsedDate);
  return {
    id: `custom-${p.id}`,
    slug: p.slug,
    title: p.title,
    dateText: p.dateText,
    dateRelative,
    dateISO: p.dateISO,
    excerpt: (content?.contentHtml ?? "").replace(/<[^>]+>/g, " ").slice(0, 220).trim(),
    summary,
    image: p.image ?? null,
  };
}

router.get("/", async (_req, res) => {
  const posts = getBlogPosts();
  const customPosts = await listAllCustomPosts();
  const metaById = await getAllPostMeta();

  const visibleLegacyPosts = posts.filter((p) => !metaById[p.id]?.hidden);
  // Rascunhos (published:false) nunca aparecem na listagem pública —
  // só são visíveis via link de prévia com token (ver GET /:slug).
  const visibleCustomPosts = customPosts.filter((p) => p.published && !metaById[`custom-${p.id}`]?.hidden);
  const legacySummaries = visibleLegacyPosts.map((p) => legacyToSummary(p, metaById[p.id]?.summary ?? null));
  const customSummaries = await Promise.all(
    visibleCustomPosts.map((p) => customToSummary(p, metaById[`custom-${p.id}`]?.summary ?? null))
  );

  const merged = [...legacySummaries, ...customSummaries].sort((a, b) =>
    (a.dateISO ?? "") < (b.dateISO ?? "") ? 1 : -1
  );
  res.json(merged);
});

router.get("/:slug", async (req, res) => {
  const legacyPost = getBlogPostBySlug(req.params.slug);
  const customPosts = await listAllCustomPosts();
  const customMatch = customPosts.find((p) => p.slug === req.params.slug);

  // Notícia em rascunho: só é visível com o token de prévia correto na
  // query string (?preview=<token>) — qualquer outro acesso trata como
  // se o post não existisse publicamente.
  const previewToken = typeof req.query.preview === "string" ? req.query.preview : null;
  const isAuthorizedPreview = Boolean(
    customMatch && !customMatch.published && previewToken && previewToken === customMatch.previewToken
  );
  const customVisible = customMatch && (customMatch.published || isAuthorizedPreview);

  if (!legacyPost && !customVisible) {
    // Sem post atual com esse slug: pode ser uma URL antiga de uma notícia
    // que teve o slug alterado no admin — nesse caso devolvemos para onde
    // ela foi (redirect amigável de SEO), em vez de 404.
    const redirectTarget = await resolveSlugRedirect(req.params.slug);
    if (redirectTarget && redirectTarget.published) {
      res.json({ redirect: true, slug: redirectTarget.slug });
      return;
    }
    res.status(404).json({ error: "Notícia não encontrada" });
    return;
  }

  const metaById = await getAllPostMeta();
  const postId = customMatch ? `custom-${customMatch.id}` : legacyPost!.id;
  if (metaById[postId]?.hidden) {
    res.status(404).json({ error: "Notícia não encontrada" });
    return;
  }

  const allLegacy = getBlogPosts().filter((p) => !metaById[p.id]?.hidden);
  const allCustom = customPosts.filter((p) => p.published && !metaById[`custom-${p.id}`]?.hidden);
  const allSummaries = [
    ...allLegacy.map((p) => legacyToSummary(p, metaById[p.id]?.summary ?? null)),
    ...(await Promise.all(allCustom.map((p) => customToSummary(p, metaById[`custom-${p.id}`]?.summary ?? null)))),
  ];

  if (customMatch) {
    const id = `custom-${customMatch.id}`;
    const content = await getPostContent(id);
    const meta = await getPostMeta(id);
    const relatedIds = meta?.relatedIds?.filter((rid) => rid !== id) ?? [];
    let relatedPosts: PostSummary[];
    if (relatedIds.length > 0) {
      relatedPosts = relatedIds
        .map((rid) => allSummaries.find((s) => s.id === rid))
        .filter((s): s is PostSummary => Boolean(s));
    } else {
      const others = allSummaries.filter((s) => s.id !== id);
      relatedPosts = [...others].sort(() => Math.random() - 0.5).slice(0, 2);
    }

    res.json({
      id,
      slug: customMatch.slug,
      title: customMatch.title,
      subtitle: customMatch.subtitle ?? null,
      summary: meta?.summary ?? null,
      dateText: customMatch.dateText,
      dateRelative: customMatch.dateText,
      dateISO: customMatch.dateISO,
      author: customMatch.author ?? null,
      contentText: (content?.contentHtml ?? "").replace(/<[^>]+>/g, " ").trim(),
      contentHtml: content?.contentHtml ?? "<p>Conteúdo em preparação.</p>",
      images: customMatch.images && customMatch.images.length > 0
        ? customMatch.images
        : customMatch.image
          ? [customMatch.image]
          : [],
      relatedPosts,
    });
    return;
  }

  const post = legacyPost!;
  const { dateText, dateRelative, dateISO } = formatLegacyDate(post.dateText);
  const meta = await getPostMeta(post.id);
  const content = await getPostContent(post.id);

  let relatedPosts: PostSummary[];
  const relatedIds = meta?.relatedIds?.filter((id) => id !== post.id) ?? [];
  if (relatedIds.length > 0) {
    relatedPosts = relatedIds
      .map((id) => allSummaries.find((s) => s.id === id))
      .filter((s): s is PostSummary => Boolean(s));
  } else {
    const others = allSummaries.filter((s) => s.id !== post.id);
    relatedPosts = [...others].sort(() => Math.random() - 0.5).slice(0, 2);
  }

  res.json({
    id: post.id,
    slug: post.slug,
    title: post.title,
    summary: meta?.summary ?? null,
    dateText,
    dateRelative,
    dateISO,
    author: post.author ?? null,
    contentText: post.contentText,
    contentHtml: content?.contentHtml ?? plainTextToPostHtml(post.contentText),
    images: toMediaUrls(post.images.map((i) => i.localPath ?? "")),
    relatedPosts,
  });
});

export default router;
