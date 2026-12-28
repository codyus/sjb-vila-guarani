import { Router } from "express";
import { getBlogPostBySlug, getBlogPosts } from "../data/repository";
import { getAllPostMeta, getPostMeta } from "../data/postMeta";
import { getPostContent } from "../data/postContent";
import {
  CustomPostDoc,
  getCustomPost,
  getCustomPostBySlug,
  getRelatedCandidates,
  incrementRelatedCount,
  listAllCustomPosts,
  resolveSlugRedirect,
} from "../data/customPosts";
import { getCachedPostsList, setCachedPostsList } from "../services/postsListCache";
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

/**
 * Posts criados pelo admin (não vêm do scraping) convertidos para o
 * mesmo formato público. Diferente da versão antiga, não lê
 * postContent: usa o campo `excerpt`, mantido em sincronia em toda
 * escrita de conteúdo (ver setCustomPostExcerpt em data/customPosts.ts),
 * o que elimina 1 leitura de Firestore por notícia aqui.
 */
function customToSummary(p: CustomPostDoc, summary: string | null): PostSummary {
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
    excerpt: p.excerpt ?? "",
    summary,
    image: p.image ?? null,
  };
}

/** Resolve um id de relacionada manual (relatedIds) — custom-* ou legado — sem listar tudo. */
async function resolveSummaryById(id: string): Promise<PostSummary | null> {
  if (id.startsWith("custom-")) {
    const customId = id.slice("custom-".length);
    const doc = await getCustomPost(customId);
    if (!doc) return null;
    const meta = await getPostMeta(id);
    return customToSummary(doc, meta?.summary ?? null);
  }
  const legacy = getBlogPosts().find((p) => p.id === id);
  if (!legacy) return null;
  const meta = await getPostMeta(id);
  return legacyToSummary(legacy, meta?.summary ?? null);
}

/**
 * Escolhe até 2 notícias relacionadas para `excludeId` (custom-* ou
 * legado). Se `manualRelatedIds` tiver algo, só resolve esses ids
 * direto (sem contar/incrementar rodízio). Caso contrário, usa o
 * rodízio por relatedCount entre customPosts publicadas e não ocultas
 * (ver getRelatedCandidates) e soma 1 no relatedCount das escolhidas —
 * exceto em prévia de rascunho (isPreview), para não distorcer o
 * rodízio com acessos de quem ainda está revisando o rascunho.
 *
 * Nunca lança: falha ao incrementar é capturada e logada dentro de
 * incrementRelatedCount, sem derrubar a resposta.
 */
async function pickRelatedPosts(
  excludeId: string,
  manualRelatedIds: string[] | undefined,
  isPreview: boolean
): Promise<PostSummary[]> {
  if (manualRelatedIds && manualRelatedIds.length > 0) {
    const ids = manualRelatedIds.filter((id) => id !== excludeId);
    const resolved = await Promise.all(ids.map(resolveSummaryById));
    return resolved.filter((s): s is PostSummary => s !== null);
  }

  // Busca 3 candidatas (menos escolhidas primeiro) e descarta a própria
  // notícia, ficando com as 2 primeiras restantes — ver getRelatedCandidates.
  const candidates = await getRelatedCandidates(3);
  const chosen = candidates.filter((c) => `custom-${c.id}` !== excludeId).slice(0, 2);

  if (chosen.length > 0 && !isPreview) {
    await incrementRelatedCount(chosen.map((c) => c.id));
  }

  const metas = await Promise.all(chosen.map((c) => getPostMeta(`custom-${c.id}`)));
  const summaries = chosen.map((c, i) => customToSummary(c, metas[i]?.summary ?? null));

  // Menos de 2 candidatas em customPosts (coleção pequena, ainda sem
  // backfill, ou tudo oculto): completa com posts legados em memória,
  // sem custo de Firestore.
  if (summaries.length < 2) {
    const legacyPool = getBlogPosts().filter((p) => p.id !== excludeId);
    const needed = 2 - summaries.length;
    const picks = [...legacyPool].sort(() => Math.random() - 0.5).slice(0, needed);
    summaries.push(...picks.map((p) => legacyToSummary(p, null)));
  }

  return summaries;
}

router.get("/", async (_req, res) => {
  const cached = getCachedPostsList<PostSummary[]>();
  if (cached) {
    res.json(cached);
    return;
  }

  const posts = getBlogPosts();
  const customPosts = await listAllCustomPosts();
  const metaById = await getAllPostMeta();

  const visibleLegacyPosts = posts.filter((p) => !metaById[p.id]?.hidden);
  // Rascunhos (published:false) nunca aparecem na listagem pública —
  // só são visíveis via link de prévia com token (ver GET /:slug).
  const visibleCustomPosts = customPosts.filter((p) => p.published && !p.hidden);
  const legacySummaries = visibleLegacyPosts.map((p) => legacyToSummary(p, metaById[p.id]?.summary ?? null));
  // Sem leitura de postContent por item: usa customPosts.excerpt
  // (mantido em sincronia em toda escrita — ver data/postContent.ts).
  const customSummaries = visibleCustomPosts.map((p) =>
    customToSummary(p, metaById[`custom-${p.id}`]?.summary ?? null)
  );

  const merged = [...legacySummaries, ...customSummaries].sort((a, b) =>
    (a.dateISO ?? "") < (b.dateISO ?? "") ? 1 : -1
  );
  setCachedPostsList(merged);
  res.json(merged);
});

router.get("/:slug", async (req, res) => {
  const legacyPost = getBlogPostBySlug(req.params.slug);
  // Busca direta por slug (where + limit(1)) em vez de listar toda a
  // coleção — era a principal causa das ~2000 leituras por requisição.
  const customMatch = await getCustomPostBySlug(req.params.slug);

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

  const postId = customMatch ? `custom-${customMatch.id}` : legacyPost!.id;
  // Lê só o meta/conteúdo da própria notícia — nunca getAllPostMeta()
  // nem listAllCustomPosts() nesta rota.
  const meta = await getPostMeta(postId);
  if (meta?.hidden) {
    res.status(404).json({ error: "Notícia não encontrada" });
    return;
  }

  if (customMatch) {
    const id = `custom-${customMatch.id}`;
    const content = await getPostContent(id);
    const relatedIds = meta?.relatedIds?.filter((rid) => rid !== id);
    const relatedPosts = await pickRelatedPosts(id, relatedIds, isAuthorizedPreview);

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
  const content = await getPostContent(post.id);

  const relatedIds = meta?.relatedIds?.filter((rid) => rid !== post.id);
  const relatedPosts = await pickRelatedPosts(post.id, relatedIds, false);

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
