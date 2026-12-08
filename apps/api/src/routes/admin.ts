import { Router } from "express";
import { requireAuth, requireSuperAdmin } from "../middleware/auth";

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

export default router;
