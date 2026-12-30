/**
 * Gerenciamento de usuários administrativos (coleção `superadmins`),
 * tela nova pedida por Alexandre para não depender mais de edição
 * manual direto no Firestore quando é preciso dar/tirar acesso de
 * admin a alguém. Usa o mesmo mecanismo de permissão que já existia
 * (middleware/auth.ts): um documento por e-mail na coleção
 * `superadmins`, com campo `role: 'admin' | 'superadmin'`.
 *
 * Toda a rota exige requireSuperAdmin: só quem já é superadmin pode
 * gerenciar outros usuários administrativos (inclusive promover
 * alguém a superadmin ou revogar acesso de outro admin).
 */
import { Router } from "express";
import { requireAuth, requireSuperAdmin } from "../middleware/auth";
import {
  countSuperAdmins,
  createAdminUser,
  deleteAdminUser,
  getAdminUser,
  listAdminUsers,
  updateAdminUserRole,
  type AdminRole,
} from "../data/adminUsersRepository";
import { logAdminAction } from "../services/auditLog";

const router = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidRole(value: unknown): value is AdminRole {
  return value === "admin" || value === "superadmin";
}

router.use(requireAuth, requireSuperAdmin);

/** Lista todos os usuários administrativos cadastrados. */
router.get("/", async (_req, res) => {
  const users = await listAdminUsers();
  res.json(users);
});

/**
 * Concede acesso administrativo a um e-mail (cria o documento em
 * `superadmins`). Não cria conta no Firebase Auth — a pessoa precisa
 * já ter (ou criar depois) uma conta com esse e-mail para conseguir
 * logar; este endpoint só concede a permissão.
 */
router.post("/", async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const role = req.body?.role;

  if (!email || !EMAIL_RE.test(email)) {
    res.status(400).json({ error: "email válido é obrigatório" });
    return;
  }
  if (!isValidRole(role)) {
    res.status(400).json({ error: "role deve ser 'admin' ou 'superadmin'" });
    return;
  }

  const existing = await getAdminUser(email);
  if (existing) {
    res.status(409).json({ error: "Este e-mail já tem acesso administrativo" });
    return;
  }

  const created = await createAdminUser({ email, role, createdBy: req.user!.email });

  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: "create",
    entityType: "adminUser",
    entityId: email,
    after: { email, role },
  });

  res.status(201).json(created);
});

/**
 * Altera o papel (admin/superadmin) de um usuário administrativo já
 * existente. Bloqueia a operação se o alvo for o único superadmin
 * restante e a troca o rebaixaria para admin comum — evita lockout
 * (ninguém mais com poder de gerenciar usuários).
 */
router.patch("/:id", async (req, res) => {
  const email = decodeURIComponent(req.params.id).trim().toLowerCase();
  const role = req.body?.role;

  if (!isValidRole(role)) {
    res.status(400).json({ error: "role deve ser 'admin' ou 'superadmin'" });
    return;
  }

  const before = await getAdminUser(email);
  if (!before) {
    res.status(404).json({ error: "Usuário administrativo não encontrado" });
    return;
  }

  if (before.role === "superadmin" && role !== "superadmin") {
    const superAdminCount = await countSuperAdmins();
    if (superAdminCount <= 1) {
      res.status(400).json({ error: "Não é possível remover o único superadministrador restante" });
      return;
    }
  }

  const updated = await updateAdminUserRole(email, role, req.user!.email);

  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: "update",
    entityType: "adminUser",
    entityId: email,
    before: { email: before.email, role: before.role },
    after: { email, role },
  });

  res.json(updated);
});

/**
 * Revoga o acesso administrativo (remove o documento de
 * `superadmins`). A conta do Firebase Auth em si não é tocada — a
 * pessoa só deixa de conseguir passar pelo requireAdmin/requireSuperAdmin.
 * Bloqueia se o alvo for o único superadmin restante, pelo mesmo
 * motivo da troca de papel acima.
 */
router.delete("/:id", async (req, res) => {
  const email = decodeURIComponent(req.params.id).trim().toLowerCase();

  const before = await getAdminUser(email);
  if (!before) {
    res.status(404).json({ error: "Usuário administrativo não encontrado" });
    return;
  }

  if (before.role === "superadmin") {
    const superAdminCount = await countSuperAdmins();
    if (superAdminCount <= 1) {
      res.status(400).json({ error: "Não é possível remover o único superadministrador restante" });
      return;
    }
  }

  await deleteAdminUser(email);

  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: "delete",
    entityType: "adminUser",
    entityId: email,
    before: { email: before.email, role: before.role },
    after: null,
  });

  res.json({ ok: true });
});

export default router;
