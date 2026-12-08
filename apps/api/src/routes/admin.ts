import { Router } from "express";
import { requireAuth, requireSuperAdmin } from "../middleware/auth";
import { getBlogPosts } from "../data/repository";
import { getAllPostMeta, setPostMeta } from "../data/postMeta";

const router = Router();

/**
 * Endpoint de verificação: confirma que o token do Firebase Auth é
 * válido e se o usuário é superadmin. Usado pela tela de login do
 * admin para decidir se libera o acesso. Mais rotas administrativas
 * (CRUD de conteúdo) serão adicionadas aqui, todas atrás de
 * requireAuth + requireSuperAdmin.
 */
router.get("/whoami", requireAuth, requireSuperAdmin, (req, res) => {
  res.json({ email: req.user!.email, isSuperAdmin: req.user!.isSuperAdmin });
});

/**
 * Lista posts de "Acontece na Paróquia" para a tela de gestão do
 * admin, com os relatedIds já salvos (se houver), para popular o
 * seletor de notícias relacionadas.
 */
router.get("/posts", requireAuth, requireSuperAdmin, async (_req, res) => {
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
router.patch("/posts/:id", requireAuth, requireSuperAdmin, async (req, res) => {
  const { relatedIds } = req.body as { relatedIds?: unknown };
  if (!Array.isArray(relatedIds) || !relatedIds.every((id) => typeof id === "string")) {
    res.status(400).json({ error: "relatedIds deve ser um array de strings" });
    return;
  }
  await setPostMeta(req.params.id, { relatedIds });
  res.json({ ok: true });
});

export default router;
