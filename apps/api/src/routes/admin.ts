import { Router } from "express";
import { requireAdmin, requireAuth, requireSuperAdmin } from "../middleware/auth";
import { getBlogPosts, getHome } from "../data/repository";
import { getAllPostMeta, setPostMeta } from "../data/postMeta";
import { getAllPostContent, getPostContent, setPostContent } from "../data/postContent";
import { changeCustomPostSlug, createCustomPost, ensurePreviewToken, listAllCustomPosts, updateCustomPost } from "../data/customPosts";
import { plainTextToPostHtml, sanitizePostHtml } from "../services/postHtml";
import { fallbackAboutPriests, getAboutPriests, getHomeHero, setAboutPriests, setHomeHero, fallbackHomeHero, getContacts, setContacts, fallbackContacts, type AboutPriests, type HomeHero, type HomeHeroCta, type SiteContacts, type ContactPhone } from "../data/siteConfig";
import {
  createHomeBanner,
  deleteHomeBanner,
  getHomeBanner,
  listAllHomeBanners,
  setHomeBanners,
  updateHomeBanner,
} from "../data/bannersRepository";
import {
  createHomeCarousel,
  deleteHomeCarousel,
  deleteHomeCarouselImage,
  getHomeCarousel,
  listAllHomeCarousels,
  normalizeCarouselImages,
  setHomeCarousels,
  updateHomeCarousel,
  type HomeCarouselDoc,
} from "../data/carouselsRepository";
import { logAdminAction } from "../services/auditLog";
import { hasUpdateConflict } from "../services/optimisticConcurrency";
import { toMediaUrl, toMediaUrls, toMediaUrlFromSourceUrl } from "../utils/mediaUrl";
import { formatLegacyDate } from "../utils/dateFormat";

const router = Router();

/**
 * Endpoint de verificação: confirma que o token do Firebase Auth é
 * válido e devolve o papel do usuário (admin/superadmin). Usado pela
 * tela de login do admin para decidir se libera o acesso e quais
 * ações mostrar.
 */
router.get("/whoami", requireAuth, requireAdmin, (req, res) => {
  res.json({
    email: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    isSuperAdmin: req.user!.isSuperAdmin,
    isAdmin: req.user!.isAdmin,
  });
});

/**
 * Lista posts de \"Acontece na Paróquia\" para a tela de gestão do
 * admin, com os relatedIds já salvos (se houver), para popular o
 * seletor de notícias relacionadas. Inclui tanto os posts legados
 * (scraping) quanto os criados diretamente pelo admin (customPosts),
 * ordenados por data decrescente, cada um já com a foto de capa
 * resolvida (ver issue reportada: nenhuma notícia aparecia com foto
 * no admin, mesmo tendo no site).
 */
router.get("/posts", requireAuth, requireAdmin, async (_req, res) => {
  const legacyPosts = getBlogPosts();
  const customPosts = await listAllCustomPosts();
  const metaById = await getAllPostMeta();
  const contentById = await getAllPostContent();

  const legacyMapped = legacyPosts.map((p) => {
    const formattedDate = formatLegacyDate(p.dateText);
    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      dateText: formattedDate.dateText,
      dateISO: formattedDate.dateISO,
      dateSortKey: formattedDate.dateISO ? new Date(formattedDate.dateISO).getTime() : Number(p.id),
      image: toMediaUrl(p.featuredImage?.localPath)
        ?? toMediaUrls(p.images.map((i) => i.localPath ?? "")).at(0)
        ?? toMediaUrlFromSourceUrl(p.featuredImage?.url, "posts")
        ?? toMediaUrlFromSourceUrl(p.images.at(0)?.url, "posts")
        ?? null,
      relatedIds: metaById[p.id]?.relatedIds ?? [],
      hidden: metaById[p.id]?.hidden ?? false,
      deletedAtMs: metaById[p.id]?.deletedAtMs ?? null,
      subtitle: null,
      summary: metaById[p.id]?.summary ?? null,
      contentHtml: contentById[p.id]?.contentHtml ?? plainTextToPostHtml(p.contentText),
      metaUpdatedAt: metaById[p.id]?.updatedAt ?? null,
      contentUpdatedAt: contentById[p.id]?.updatedAt ?? null,
      // Posts legados (scraping) não têm conceito de rascunho — sempre publicados, sem link de prévia.
      published: true,
      previewToken: null,
    };
  });

  const customMapped = await Promise.all(customPosts.map(async (p) => {
    const parsedDate = new Date(p.dateISO);
    const dateSortKey = Number.isNaN(parsedDate.getTime()) ? p.createdAtMs : parsedDate.getTime();
    return {
      id: `custom-${p.id}`,
      slug: p.slug,
      title: p.title,
      dateText: p.dateText,
      dateISO: Number.isNaN(parsedDate.getTime()) ? null : parsedDate.toISOString(),
      dateSortKey,
      image: p.image ?? null,
      relatedIds: metaById[`custom-${p.id}`]?.relatedIds ?? [],
      hidden: metaById[`custom-${p.id}`]?.hidden ?? false,
      deletedAtMs: metaById[`custom-${p.id}`]?.deletedAtMs ?? null,
      subtitle: p.subtitle ?? null,
      summary: metaById[`custom-${p.id}`]?.summary ?? null,
      contentHtml: contentById[`custom-${p.id}`]?.contentHtml ?? "",
      metaUpdatedAt: metaById[`custom-${p.id}`]?.updatedAt ?? null,
      contentUpdatedAt: contentById[`custom-${p.id}`]?.updatedAt ?? null,
      published: p.published,
      previewToken: await ensurePreviewToken(p),
    };
  }));

  const merged = [...legacyMapped, ...customMapped].sort((a, b) => b.dateSortKey - a.dateSortKey);
  res.json(merged.map(({ dateSortKey: _dateSortKey, ...rest }) => rest));
});

/**
 * Cria uma notícia inteiramente nova pelo admin (diferente dos posts
 * legados, que vêm só-leitura do scraping). Opcionalmente recebe a URL
 * de uma imagem de capa já enviada via POST /admin/upload (entityPrefix
 * "posts"). O conteúdo (contentHtml) é editado depois, pelo mesmo PATCH
 * /posts/:id/content já usado para os posts legados.
 */
router.post("/posts", requireAuth, requireAdmin, async (req, res) => {
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  if (!title) {
    res.status(400).json({ error: "title é obrigatório" });
    return;
  }
  const image = typeof req.body?.image === "string" && req.body.image.trim() ? req.body.image.trim() : null;
  const author = typeof req.body?.author === "string" && req.body.author.trim() ? req.body.author.trim() : undefined;
  const subtitle =
    typeof req.body?.subtitle === "string" && req.body.subtitle.trim() ? req.body.subtitle.trim() : undefined;

  const created = await createCustomPost({ title, image, author, subtitle });
  const id = `custom-${created.id}`;

  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: "create",
    entityType: "post",
    entityId: id,
    after: { title: created.title, slug: created.slug, image: created.image, subtitle: created.subtitle ?? null },
  });

  res.status(201).json({
    id,
    slug: created.slug,
    title: created.title,
    subtitle: created.subtitle ?? null,
    summary: null,
    dateText: created.dateText,
    dateISO: created.dateISO,
    image: created.image,
    relatedIds: [],
    hidden: false,
    contentHtml: "",
    published: created.published,
    previewToken: created.previewToken,
  });
});

/** Salva metadados editáveis (relacionadas, visibilidade, resumo, subtítulo, slug e/ou status de publicação) de um post. */
router.patch("/posts/:id", requireAuth, requireAdmin, async (req, res) => {
  const { relatedIds, hidden, summary, subtitle, slug, published, expectedUpdatedAt } = req.body as {
    relatedIds?: unknown;
    hidden?: unknown;
    summary?: unknown;
    subtitle?: unknown;
    slug?: unknown;
    published?: unknown;
    expectedUpdatedAt?: unknown;
  };
  const metaPatch: { relatedIds?: string[]; hidden?: boolean; summary?: string } = {};

  if (relatedIds !== undefined) {
    if (!Array.isArray(relatedIds) || !relatedIds.every((id) => typeof id === "string")) {
      res.status(400).json({ error: "relatedIds deve ser um array de strings" });
      return;
    }
    metaPatch.relatedIds = relatedIds;
  }
  if (hidden !== undefined) {
    if (typeof hidden !== "boolean") {
      res.status(400).json({ error: "hidden deve ser booleano" });
      return;
    }
    metaPatch.hidden = hidden;
  }
  if (summary !== undefined) {
    if (typeof summary !== "string") {
      res.status(400).json({ error: "summary deve ser uma string" });
      return;
    }
    metaPatch.summary = summary.trim();
  }

  // Subtítulo, slug e status de publicação só existem no documento
  // customPosts (posts criados/migrados pelo admin) — posts legados do
  // scraping não têm onde persistir esses campos.
  if (subtitle !== undefined) {
    if (typeof subtitle !== "string") {
      res.status(400).json({ error: "subtitle deve ser uma string" });
      return;
    }
    if (!req.params.id.startsWith("custom-")) {
      res.status(400).json({ error: "subtitle só pode ser editado em notícias criadas pelo admin" });
      return;
    }
    await updateCustomPost(req.params.id.slice("custom-".length), { subtitle: subtitle.trim() });
  }

  let newSlug: string | undefined;
  if (slug !== undefined) {
    if (typeof slug !== "string" || !slug.trim()) {
      res.status(400).json({ error: "slug deve ser uma string não vazia" });
      return;
    }
    if (!req.params.id.startsWith("custom-")) {
      res.status(400).json({ error: "slug só pode ser editado em notícias criadas pelo admin" });
      return;
    }
    const updated = await changeCustomPostSlug(req.params.id.slice("custom-".length), slug.trim());
    if (!updated) {
      res.status(404).json({ error: "Notícia não encontrada" });
      return;
    }
    newSlug = updated.slug;
  }

  let newPublished: boolean | undefined;
  if (published !== undefined) {
    if (typeof published !== "boolean") {
      res.status(400).json({ error: "published deve ser booleano" });
      return;
    }
    if (!req.params.id.startsWith("custom-")) {
      res.status(400).json({ error: "published só pode ser alterado em notícias criadas pelo admin" });
      return;
    }
    await updateCustomPost(req.params.id.slice("custom-".length), { published });
    newPublished = published;
  }

  if (Object.keys(metaPatch).length === 0 && subtitle === undefined && newSlug === undefined && newPublished === undefined) {
    res.status(400).json({ error: "informe relatedIds, hidden, summary, subtitle, slug e/ou published" });
    return;
  }

  const before = await getAllPostMeta().then((m) => m[req.params.id]);
  if (hasUpdateConflict(before?.updatedAt, expectedUpdatedAt)) {
    res.status(409).json({ error: "conflict", latest: before });
    return;
  }
  if (Object.keys(metaPatch).length > 0) {
    await setPostMeta(req.params.id, metaPatch, req.user!.email);
  }
  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: newPublished !== undefined ? (newPublished ? "publish" : "unpublish") : hidden !== undefined ? "hide" : "update",
    entityType: "post",
    entityId: req.params.id,
    before: before ?? null,
    after: {
      ...(before ?? {}),
      ...metaPatch,
      ...(subtitle !== undefined ? { subtitle } : {}),
      ...(newSlug !== undefined ? { slug: newSlug } : {}),
      ...(newPublished !== undefined ? { published: newPublished } : {}),
    },
  });
  res.json({
    ok: true,
    ...metaPatch,
    ...(subtitle !== undefined ? { subtitle } : {}),
    ...(newSlug !== undefined ? { slug: newSlug } : {}),
    ...(newPublished !== undefined ? { published: newPublished } : {}),
  });
});

/**
 * Move um post para a lixeira (soft-delete): continua existindo e
 * oculto do público (igual a hidden:true), mas fica marcado com
 * deletedAtMs para o job diário (scripts/cleanup_trashed_posts.ts)
 * excluir definitivamente depois de 7 dias. Pedido do Alexandre em
 * 12/12/2026: manter a opção de ocultar/mostrar separada, e adicionar
 * exclusão com lixeira por cima dela.
 */
router.patch("/posts/:id/trash", requireAuth, requireAdmin, async (req, res) => {
  const before = await getAllPostMeta().then((m) => m[req.params.id]);
  const metaPatch = { hidden: true, deletedAtMs: Date.now() };
  await setPostMeta(req.params.id, metaPatch);
  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: "delete",
    entityType: "post",
    entityId: req.params.id,
    before: before ?? null,
    after: { ...(before ?? {}), ...metaPatch },
  });
  res.json({ ok: true, ...metaPatch });
});

/**
 * Restaura um post da lixeira: some de lá e volta a aparecer no site
 * (hidden:false). Se o admin quiser mantê-lo oculto mas fora da
 * lixeira, pode ocultar de novo normalmente depois de restaurar.
 */
router.patch("/posts/:id/restore", requireAuth, requireAdmin, async (req, res) => {
  const before = await getAllPostMeta().then((m) => m[req.params.id]);
  if (!before?.deletedAtMs) {
    res.status(400).json({ error: "Este post não está na lixeira" });
    return;
  }
  const metaPatch = { hidden: false, deletedAtMs: null };
  await setPostMeta(req.params.id, metaPatch);
  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: "update",
    entityType: "post",
    entityId: req.params.id,
    before,
    after: { ...before, ...metaPatch },
  });
  res.json({ ok: true, ...metaPatch });
});

/** Salva o conteúdo HTML formatado de um post, após sanitização no backend. */
router.patch("/posts/:id/content", requireAuth, requireAdmin, async (req, res) => {
  const contentHtml = typeof req.body?.contentHtml === "string" ? req.body.contentHtml : null;
  if (contentHtml === null) {
    res.status(400).json({ error: "contentHtml deve ser uma string" });
    return;
  }

  const before = await getPostContent(req.params.id);
  if (hasUpdateConflict(before?.updatedAt, req.body?.expectedUpdatedAt)) {
    res.status(409).json({ error: "conflict", latest: before });
    return;
  }
  const normalized = sanitizePostHtml(contentHtml);
  await setPostContent(req.params.id, { contentHtml: normalized }, req.user!.email);
  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: "update",
    entityType: "postContent",
    entityId: req.params.id,
    before: before ?? null,
    after: { contentHtml: normalized },
  });
  res.json(await getPostContent(req.params.id));
});

/** Valida o corpo recebido para salvar o hero da home. Retorna a mensagem de erro, ou null se válido. */
function validateHomeHeroBody(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return "Corpo inválido";
  const { title, subtitle, summary, featured, ctas } = body as Record<string, unknown>;

  if (typeof title !== "string") return "title deve ser uma string";
  if (typeof subtitle !== "string") return "subtitle deve ser uma string";
  if (typeof summary !== "string") return "summary deve ser uma string";
  if (typeof featured !== "boolean") return "featured deve ser booleano";
  if (!Array.isArray(ctas)) return "ctas deve ser um array";

  for (const cta of ctas) {
    if (typeof cta !== "object" || cta === null) return "cada CTA deve ser um objeto";
    const { label, href, order, hidden } = cta as Record<string, unknown>;
    if (typeof label !== "string" || label.trim() === "") return "cada CTA precisa de um label (texto do botão)";
    if (typeof href !== "string" || href.trim() === "") return "cada CTA precisa de um href (link de destino)";
    if (typeof order !== "number") return "cada CTA precisa de um order numérico";
    if (typeof hidden !== "boolean") return "cada CTA precisa de um hidden booleano";
  }

  return null;
}

/**
 * Lê o hero da home atualmente editado para a tela de admin: o
 * documento salvo no Firestore, ou (se nunca foi criado) o fallback
 * derivado de data/extracted.json, para que o editor já abra populado
 * com o texto hoje exibido no site (ver issue #41).
 */
router.get("/home-hero", requireAuth, requireAdmin, async (_req, res) => {
  const home = getHome();
  const saved = await getHomeHero();
  const hero = saved ? { ...saved, featured: saved.featured ?? true } : fallbackHomeHero(home.headings);
  res.json(hero);
});

/**
 * Salva o hero da home inteiro: título, subtítulo, resumo e a lista
 * de CTAs (cada uma com label, href, order e hidden). A lista de CTAs
 * é gerenciada como um todo pela tela de admin (adicionar, remover,
 * reordenar, ocultar/mostrar) e persistida de uma vez só, no mesmo
 * padrão usado pela tela de notícias relacionadas (PATCH /posts/:id).
 *
 * Exclusão de CTA individual não é tratada como uma ação sensível à
 * parte (diferente de excluir um post inteiro): ela acontece dentro
 * dessa mesma escrita de requireAdmin, não requireSuperAdmin.
 */
router.put("/home-hero", requireAuth, requireAdmin, async (req, res) => {
  const validationError = validateHomeHeroBody(req.body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  const hero = req.body as HomeHero;
  const normalized: HomeHero = {
    title: hero.title,
    subtitle: hero.subtitle,
    summary: hero.summary,
    featured: hero.featured,
    ctas: hero.ctas.map((cta: HomeHeroCta) => ({
      label: cta.label,
      href: cta.href,
      order: cta.order,
      hidden: cta.hidden,
    })),
  };

  const before = await getHomeHero();
  if (hasUpdateConflict(before?.updatedAt, (req.body as Record<string, unknown>).expectedUpdatedAt)) {
    res.status(409).json({ error: "conflict", latest: before });
    return;
  }
  await setHomeHero(normalized, req.user!.email);
  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: "update",
    entityType: "homeHero",
    entityId: "homeHero",
    before: before ?? null,
    after: normalized,
  });
  res.json(await getHomeHero());
});

function validateAboutPriestsBody(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return "Corpo inválido";
  const value = body as Record<string, unknown>;
  for (const field of ["title", "subtitle", "bio", "imageUrl"]) {
    if (typeof value[field] !== "string") return `${field} deve ser uma string`;
  }
  if (!(value.imageUrl as string).trim()) return "imageUrl não pode ficar vazio";
  return null;
}

/** Retorna o singleton administrável ou os valores que a home legada exibe hoje. */
router.get("/sobre-padres", requireAuth, requireAdmin, async (_req, res) => {
  const home = getHome();
  const aboutPriests = (await getAboutPriests()) ?? fallbackAboutPriests(home.headings, home.paragraphs);
  res.json(aboutPriests);
});

/** Salva a seção Sobre os Padres e registra antes/depois no audit log. */
router.put("/sobre-padres", requireAuth, requireAdmin, async (req, res) => {
  const validationError = validateAboutPriestsBody(req.body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  const aboutPriests: AboutPriests = {
    title: req.body.title.trim(),
    subtitle: req.body.subtitle.trim(),
    bio: req.body.bio.trim(),
    imageUrl: req.body.imageUrl.trim(),
  };
  const before = await getAboutPriests();
  if (hasUpdateConflict(before?.updatedAt, req.body?.expectedUpdatedAt)) {
    res.status(409).json({ error: "conflict", latest: before });
    return;
  }
  await setAboutPriests(aboutPriests, req.user!.email);
  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: "update",
    entityType: "sobrePadres",
    entityId: "sobrePadres",
    before: before ?? null,
    after: aboutPriests,
  });
  res.json(await getAboutPriests());
});

/** Lista e gerencia os banners legados que aparecem entre o hero novo e a galeria. */
router.get("/home-banners", requireAuth, requireAdmin, async (_req, res) => {
  let configured = await listAllHomeBanners();
  if (configured.length === 0) {
    await setHomeBanners(
      getHome().banners.map((banner) => ({
        id: banner.id,
        image: toMediaUrl(banner.localPath) ?? banner.localPath ?? banner.id,
        order: banner.order,
        hidden: false,
      }))
    );
    configured = await listAllHomeBanners();
  }
  res.json(configured);
});

router.post("/home-banners", requireAuth, requireAdmin, async (req, res) => {
  const image = typeof req.body?.image === "string" ? req.body.image.trim() : "";
  if (!image) {
    res.status(400).json({ error: "image é obrigatório" });
    return;
  }
  const created = await createHomeBanner({ image });
  await logAdminAction({ actor: req.user!.email, role: req.user!.role, ip: req.user!.ip, action: "create", entityType: "homeBanner", entityId: created.id, after: created });
  res.status(201).json(created);
});

router.patch("/home-banners/:id", requireAuth, requireAdmin, async (req, res) => {
  const before = await getHomeBanner(req.params.id);
  if (!before) {
    res.status(404).json({ error: "Banner não encontrado" });
    return;
  }
  if (hasUpdateConflict(before.updatedAt, req.body?.expectedUpdatedAt)) {
    res.status(409).json({ error: "conflict", latest: before });
    return;
  }
  const patch: Record<string, unknown> = {};
  if (req.body?.image !== undefined) {
    if (typeof req.body.image !== "string" || !req.body.image.trim()) {
      res.status(400).json({ error: "image deve ser uma string não vazia" });
      return;
    }
    patch.image = req.body.image.trim();
  }
  if (req.body?.order !== undefined) {
    if (typeof req.body.order !== "number") {
      res.status(400).json({ error: "order deve ser numérico" });
      return;
    }
    patch.order = req.body.order;
  }
  if (req.body?.hidden !== undefined) {
    if (typeof req.body.hidden !== "boolean") {
      res.status(400).json({ error: "hidden deve ser booleano" });
      return;
    }
    patch.hidden = req.body.hidden;
  }
  const updated = await updateHomeBanner(req.params.id, patch, req.user!.email);
  await logAdminAction({ actor: req.user!.email, role: req.user!.role, ip: req.user!.ip, action: "update", entityType: "homeBanner", entityId: req.params.id, before, after: updated });
  res.json(updated);
});

router.delete("/home-banners/:id", requireAuth, requireSuperAdmin, async (req, res) => {
  const before = await getHomeBanner(req.params.id);
  if (!before) {
    res.status(404).json({ error: "Banner não encontrado" });
    return;
  }
  await deleteHomeBanner(req.params.id);
  await logAdminAction({ actor: req.user!.email, role: req.user!.role, ip: req.user!.ip, action: "delete", entityType: "homeBanner", entityId: req.params.id, before });
  res.json({ ok: true });
});

/** Lista e gerencia os carrosséis de fotos que aparecem na home (galerias). */
router.get("/home-carousels", requireAuth, requireAdmin, async (_req, res) => {
  let configured = await listAllHomeCarousels();
  if (configured.length === 0) {
    const home = getHome();
    await setHomeCarousels(
      home.carousels.map((c, index) => ({
        id: c.id,
        title: c.title ?? "",
        subtitle: c.subtitle ?? "",
        images: normalizeCarouselImages(toMediaUrls(c.localPaths ?? c.images ?? [])),
        order: index,
        hidden: false,
      }))
    );
    configured = await listAllHomeCarousels();
  }
  res.json(configured);
});

router.post("/home-carousels", requireAuth, requireAdmin, async (req, res) => {
  const images = normalizeCarouselImages(Array.isArray(req.body?.images) ? req.body.images : []);
  if (images.filter((image) => !image.hidden).length < 3) {
    res.status(400).json({ error: "Um carrossel deve ter pelo menos 3 imagens visíveis" });
    return;
  }
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const subtitle = typeof req.body?.subtitle === "string" ? req.body.subtitle.trim() : "";
  const created = await createHomeCarousel({ title, subtitle, images });
  await logAdminAction({ actor: req.user!.email, role: req.user!.role, ip: req.user!.ip, action: "create", entityType: "homeCarousel", entityId: created.id, after: created });
  res.status(201).json(created);
});

router.patch("/home-carousels/:id", requireAuth, requireAdmin, async (req, res) => {
  const before = await getHomeCarousel(req.params.id);
  if (!before) {
    res.status(404).json({ error: "Carrossel não encontrado" });
    return;
  }
  if (hasUpdateConflict(before.updatedAt, req.body?.expectedUpdatedAt)) {
    res.status(409).json({ error: "conflict", latest: before });
    return;
  }
  const patch: Partial<Pick<HomeCarouselDoc, "title" | "subtitle" | "images" | "order" | "hidden">> = {};
  if (req.body?.title !== undefined) {
    if (typeof req.body.title !== "string") {
      res.status(400).json({ error: "title deve ser string" });
      return;
    }
    patch.title = req.body.title.trim();
  }
  if (req.body?.subtitle !== undefined) {
    if (typeof req.body.subtitle !== "string") {
      res.status(400).json({ error: "subtitle deve ser string" });
      return;
    }
    patch.subtitle = req.body.subtitle.trim();
  }
  if (req.body?.images !== undefined) {
    if (!Array.isArray(req.body.images)) {
      res.status(400).json({ error: "images deve ser um array" });
      return;
    }
    const images = normalizeCarouselImages(req.body.images);
    const beforeUrls = before.images.map((image) => image.url);
    const nextUrls = images.map((image) => image.url);
    if (beforeUrls.some((url) => !nextUrls.includes(url))) {
      res.status(403).json({ error: "Remover fotos exige superadministrador" });
      return;
    }
    if (images.filter((image) => !image.hidden).length < 3) {
      res.status(400).json({ error: "Um carrossel deve ter pelo menos 3 imagens visíveis" });
      return;
    }
    patch.images = images;
  }
  if (req.body?.order !== undefined) {
    if (typeof req.body.order !== "number") {
      res.status(400).json({ error: "order deve ser numérico" });
      return;
    }
    patch.order = req.body.order;
  }
  if (req.body?.hidden !== undefined) {
    if (typeof req.body.hidden !== "boolean") {
      res.status(400).json({ error: "hidden deve ser booleano" });
      return;
    }
    patch.hidden = req.body.hidden;
  }
  const updated = await updateHomeCarousel(req.params.id, patch, req.user!.email);
  await logAdminAction({ actor: req.user!.email, role: req.user!.role, ip: req.user!.ip, action: "update", entityType: "homeCarousel", entityId: req.params.id, before, after: updated });
  res.json(updated);
});

router.delete("/home-carousels/:id/images/:imageIndex", requireAuth, requireSuperAdmin, async (req, res) => {
  const imageIndex = Number(req.params.imageIndex);
  if (!Number.isInteger(imageIndex) || imageIndex < 0) {
    res.status(400).json({ error: "Índice de foto inválido" });
    return;
  }
  const before = await getHomeCarousel(req.params.id);
  if (!before) {
    res.status(404).json({ error: "Carrossel não encontrado" });
    return;
  }
  if (before.images.filter((image) => !image.hidden).length <= 3 && !before.images[imageIndex]?.hidden) {
    res.status(400).json({ error: "Um carrossel deve manter pelo menos 3 imagens visíveis" });
    return;
  }
  const updated = await deleteHomeCarouselImage(req.params.id, imageIndex);
  if (!updated) {
    res.status(404).json({ error: "Foto não encontrada" });
    return;
  }
  await logAdminAction({ actor: req.user!.email, role: req.user!.role, ip: req.user!.ip, action: "delete", entityType: "homeCarouselImage", entityId: `${req.params.id}:${imageIndex}`, before, after: updated });
  res.json(updated);
});

router.delete("/home-carousels/:id", requireAuth, requireSuperAdmin, async (req, res) => {
  const before = await getHomeCarousel(req.params.id);
  if (!before) {
    res.status(404).json({ error: "Carrossel não encontrado" });
    return;
  }
  await deleteHomeCarousel(req.params.id);
  await logAdminAction({ actor: req.user!.email, role: req.user!.role, ip: req.user!.ip, action: "delete", entityType: "homeCarousel", entityId: req.params.id, before });
  res.json({ ok: true });
});


function validateContactsBody(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return "Corpo inválido";
  const value = body as Record<string, unknown>;
  for (const field of ["whatsapp", "facebookUrl", "instagramUrl"]) {
    if (typeof value[field] !== "string") return `${field} deve ser uma string`;
  }
  return null;
}

function validatePhone(value: unknown): value is ContactPhone {
  if (typeof value !== "object" || value === null) return false;
  const phone = value as Record<string, unknown>;
  return typeof phone.label === "string" && phone.label.trim() !== "" &&
    typeof phone.number === "string" && phone.number.trim() !== "" &&
    typeof phone.order === "number" && Number.isFinite(phone.order) &&
    typeof phone.hidden === "boolean";
}

async function currentContacts(): Promise<SiteContacts> {
  return (await getContacts()) ?? fallbackContacts();
}

router.get("/contacts", requireAuth, requireAdmin, async (_req, res) => {
  res.json(await currentContacts());
});

router.put("/contacts", requireAuth, requireAdmin, async (req, res) => {
  const validationError = validateContactsBody(req.body);
  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }
  const before = await currentContacts();
  if (hasUpdateConflict(before.updatedAt, req.body?.expectedUpdatedAt)) {
    res.status(409).json({ error: "conflict", latest: before });
    return;
  }
  const after: SiteContacts = {
    ...before,
    whatsapp: req.body.whatsapp.trim(),
    facebookUrl: req.body.facebookUrl.trim(),
    instagramUrl: req.body.instagramUrl.trim(),
  };
  await setContacts(after, req.user!.email);
  await logAdminAction({ actor: req.user!.email, role: req.user!.role, ip: req.user!.ip, action: "update", entityType: "contacts", entityId: "contacts", before, after });
  res.json(await currentContacts());
});

router.post("/contacts/phones", requireAuth, requireAdmin, async (req, res) => {
  const phone = req.body as Partial<ContactPhone>;
  if (typeof phone.label !== "string" || typeof phone.number !== "string") {
    res.status(400).json({ error: "label e number são obrigatórios" });
    return;
  }
  const before = await currentContacts();
  const created: ContactPhone = {
    label: phone.label.trim(),
    number: phone.number.trim(),
    order: before.phones.length,
    hidden: false,
  };
  if (!created.label || !created.number) {
    res.status(400).json({ error: "label e number não podem ficar vazios" });
    return;
  }
  const after = { ...before, phones: [...before.phones, created] };
  await setContacts(after);
  await logAdminAction({ actor: req.user!.email, role: req.user!.role, ip: req.user!.ip, action: "create", entityType: "contactPhone", entityId: String(created.order), before: null, after: created });
  res.status(201).json(created);
});

router.patch("/contacts/phones/reorder", requireAuth, requireAdmin, async (req, res) => {
  const indexes = req.body?.orderedIndexes;
  const before = await currentContacts();
  if (!Array.isArray(indexes) || indexes.length !== before.phones.length ||
      new Set(indexes).size !== indexes.length || indexes.some((index) => !Number.isInteger(index) || index < 0 || index >= before.phones.length)) {
    res.status(400).json({ error: "orderedIndexes deve ser uma permutação dos índices atuais" });
    return;
  }
  const after = { ...before, phones: indexes.map((index, order) => ({ ...before.phones[index], order })) };
  await setContacts(after);
  await logAdminAction({ actor: req.user!.email, role: req.user!.role, ip: req.user!.ip, action: "reorder", entityType: "contactPhone", entityId: "contacts", before: before.phones, after: after.phones });
  res.json(after.phones);
});

router.patch("/contacts/phones/:index", requireAuth, requireAdmin, async (req, res) => {
  const index = Number(req.params.index);
  const before = await currentContacts();
  if (!Number.isInteger(index) || index < 0 || index >= before.phones.length) {
    res.status(404).json({ error: "Telefone não encontrado" });
    return;
  }
  const candidate = { ...before.phones[index], ...req.body };
  if (!validatePhone(candidate)) {
    res.status(400).json({ error: "Telefone inválido" });
    return;
  }
  const phones = [...before.phones];
  phones[index] = { label: candidate.label.trim(), number: candidate.number.trim(), order: candidate.order, hidden: candidate.hidden };
  const after = { ...before, phones };
  await setContacts(after);
  await logAdminAction({ actor: req.user!.email, role: req.user!.role, ip: req.user!.ip, action: candidate.hidden !== before.phones[index].hidden ? "hide" : "update", entityType: "contactPhone", entityId: String(index), before: before.phones[index], after: phones[index] });
  res.json(phones[index]);
});

router.delete("/contacts/phones/:index", requireAuth, requireSuperAdmin, async (req, res) => {
  const index = Number(req.params.index);
  const before = await currentContacts();
  if (!Number.isInteger(index) || index < 0 || index >= before.phones.length) {
    res.status(404).json({ error: "Telefone não encontrado" });
    return;
  }
  const removed = before.phones[index];
  const after = { ...before, phones: before.phones.filter((_phone, phoneIndex) => phoneIndex !== index).map((phone, order) => ({ ...phone, order })) };
  await setContacts(after);
  await logAdminAction({ actor: req.user!.email, role: req.user!.role, ip: req.user!.ip, action: "delete", entityType: "contactPhone", entityId: String(index), before: removed, after: null });
  res.json({ ok: true });
});

export default router;
