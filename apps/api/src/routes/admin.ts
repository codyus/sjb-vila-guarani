import { Router } from "express";
import { requireAdmin, requireAuth } from "../middleware/auth";
import { getBlogPosts, getHome } from "../data/repository";
import { getAllPostMeta, setPostMeta } from "../data/postMeta";
import { getHomeHero, setHomeHero, fallbackHomeHero, type HomeHero, type HomeHeroCta } from "../data/siteConfig";
import { logAdminAction } from "../services/auditLog";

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
    isSuperAdmin: req.user!.isSuperAdmin,
    isAdmin: req.user!.isAdmin,
  });
});

/**
 * Lista posts de \"Acontece na Paróquia\" para a tela de gestão do
 * admin, com os relatedIds já salvos (se houver), para popular o
 * seletor de notícias relacionadas.
 */
router.get("/posts", requireAuth, requireAdmin, async (_req, res) => {
  const posts = getBlogPosts();
  const metaById = await getAllPostMeta();
  res.json(
    posts.map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.title,
      dateText: p.dateText,
      relatedIds: metaById[p.id]?.relatedIds ?? [],
    }))
  );
});

/** Salva as notícias relacionadas escolhidas no admin para um post. */
router.patch("/posts/:id", requireAuth, requireAdmin, async (req, res) => {
  const { relatedIds } = req.body as { relatedIds?: unknown };
  if (!Array.isArray(relatedIds) || !relatedIds.every((id) => typeof id === "string")) {
    res.status(400).json({ error: "relatedIds deve ser um array de strings" });
    return;
  }
  const before = await getAllPostMeta().then((m) => m[req.params.id]);
  await setPostMeta(req.params.id, { relatedIds });
  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    action: "update",
    entityType: "post",
    entityId: req.params.id,
    before: before ?? null,
    after: { relatedIds },
  });
  res.json({ ok: true });
});

/** Valida o corpo recebido para salvar o hero da home. Retorna a mensagem de erro, ou null se válido. */
function validateHomeHeroBody(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return "Corpo inválido";
  const { title, subtitle, summary, ctas } = body as Record<string, unknown>;

  if (typeof title !== "string") return "title deve ser uma string";
  if (typeof subtitle !== "string") return "subtitle deve ser uma string";
  if (typeof summary !== "string") return "summary deve ser uma string";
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
  const hero = (await getHomeHero()) ?? fallbackHomeHero(home.headings);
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
    ctas: hero.ctas.map((cta: HomeHeroCta) => ({
      label: cta.label,
      href: cta.href,
      order: cta.order,
      hidden: cta.hidden,
    })),
  };

  const before = await getHomeHero();
  await setHomeHero(normalized);
  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    action: "update",
    entityType: "homeHero",
    entityId: "homeHero",
    before: before ?? null,
    after: normalized,
  });
  res.json(normalized);
});

export default router;
