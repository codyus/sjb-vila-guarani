/**
 * Tela "Conexões MCP" do admin: mostra quais clientes (Claude, ChatGPT,
 * etc.) estão conectados com qual login, e permite revogar na hora —
 * item de segurança combinado com o Alexandre, já que essas conexões
 * conseguem operar o admin do site. Superadmin vê todas as conexões;
 * admin comum só as próprias.
 */
import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import { listActiveConnectionsForEmail, listAllActiveConnections, revokeFamily } from "../data/oauthRefreshTokensRepository";
import { logAdminAction } from "../services/auditLog";

const router = Router();

router.use(requireAuth);

router.get("/", async (req, res) => {
  const connections = req.user!.isSuperAdmin
    ? await listAllActiveConnections()
    : await listActiveConnectionsForEmail(req.user!.email);
  res.json(connections);
});

router.delete("/:familyId", async (req, res) => {
  const { familyId } = req.params;
  const connections = req.user!.isSuperAdmin
    ? await listAllActiveConnections()
    : await listActiveConnectionsForEmail(req.user!.email);
  const target = connections.find((c) => c.familyId === familyId);
  if (!target) {
    res.status(404).json({ error: "Conexão não encontrada" });
    return;
  }

  await revokeFamily(familyId);
  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    action: "delete",
    entityType: "mcpConnection",
    entityId: familyId,
    before: { clientName: target.clientName, email: target.email },
    after: null,
  });

  res.json({ ok: true });
});

export default router;
