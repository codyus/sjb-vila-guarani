import { Router } from "express";
import { getBlogPostBySlug, getBlogPosts } from "../data/repository";
import { getAllPostMeta, getPostMeta } from "../data/postMeta";
import { getPostContent } from "../data/postContent";
import { plainTextToPostHtml } from "../services/postHtml";
import { toMediaUrl, toMediaUrls } from "../utils/mediaUrl";
import { formatLegacyDate } from "../utils/dateFormat";

const router = Router();

router.get("/", async (_req, res) => {
  const posts = getBlogPosts();
  const metaById = await getAllPostMeta();
  res.json(
    posts.map((p) => {
      const { dateText, dateRelative, dateISO } = formatLegacyDate(p.dateText);
      const summary = metaById[p.id]?.summary ?? null;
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
    })
  );
});

router.get("/:slug", async (req, res) => {
  const post = getBlogPostBySlug(req.params.slug);
  if (!post) {
    res.status(404).json({ error: "Notícia não encontrada" });
    return;
  }
  const { dateText, dateRelative, dateISO } = formatLegacyDate(post.dateText);
  const meta = await getPostMeta(post.id);
  const content = await getPostContent(post.id);
  const allPosts = getBlogPosts();

  const toSummary = (p: (typeof allPosts)[number]) => {
    const legacy = formatLegacyDate(p.dateText);
    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      dateText: legacy.dateText,
      dateRelative: legacy.dateRelative,
      dateISO: legacy.dateISO,
      excerpt: p.contentText.slice(0, 220).trim(),
      summary: null,
      image: toMediaUrl(p.featuredImage?.localPath) ?? toMediaUrls(p.images.map((i) => i.localPath ?? "")).at(0) ?? null,
    };
  };

  let relatedPosts;
  const relatedIds = meta?.relatedIds?.filter((id) => id !== post.id) ?? [];
  if (relatedIds.length > 0) {
    relatedPosts = relatedIds
      .map((id) => allPosts.find((p) => p.id === id))
      .filter((p): p is (typeof allPosts)[number] => Boolean(p))
      .map(toSummary);
  } else {
    // Sem relação curada: mostra 2 itens aleatórios (exceto o atual) como indicação.
    const others = allPosts.filter((p) => p.id !== post.id);
    const shuffled = [...others].sort(() => Math.random() - 0.5);
    relatedPosts = shuffled.slice(0, 2).map(toSummary);
  }

  res.json({
    id: post.id,
    slug: post.slug,
    title: post.title,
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
