import { Router } from "express";
import { requireAdmin, requireAuth } from "../middleware/auth";
import { getBlogPosts } from "../data/repository";
import { getAllPostMeta, setPostMeta } from "../data/postMeta";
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

export default router;
