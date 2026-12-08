import { Router } from "express";
import { getBlogPostBySlug, getBlogPosts } from "../data/repository";
import { toMediaUrl, toMediaUrls } from "../utils/mediaUrl";
import { formatLegacyDate } from "../utils/dateFormat";

const router = Router();

router.get("/", (_req, res) => {
  const posts = getBlogPosts();
  res.json(
    posts.map((p) => {
      const { dateText, dateRelative, dateISO } = formatLegacyDate(p.dateText);
      return {
        id: p.id,
        slug: p.slug,
        title: p.title,
        dateText,
        dateRelative,
        dateISO,
        excerpt: p.contentText.slice(0, 220).trim(),
        image: toMediaUrl(p.featuredImage?.localPath) ?? toMediaUrls(p.images.map((i) => i.localPath ?? ""))[0] ?? null,
      };
    })
  );
});

router.get("/:slug", (req, res) => {
  const post = getBlogPostBySlug(req.params.slug);
  if (!post) {
    res.status(404).json({ error: "Notícia não encontrada" });
    return;
  }
  const { dateText, dateRelative, dateISO } = formatLegacyDate(post.dateText);
  res.json({
    id: post.id,
    slug: post.slug,
    title: post.title,
    dateText,
    dateRelative,
    dateISO,
    author: post.author ?? null,
    contentText: post.contentText,
    images: toMediaUrls(post.images.map((i) => i.localPath ?? "")),
  });
});

export default router;
