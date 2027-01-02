/**
 * Tools MCP pra gerenciar clients OAuth (DCR) fora da allowlist de
 * domínios conhecidos (config/knownOAuthHosts.ts) — ficam "pending" até
 * um superadmin aprovar manualmente. Ver routes/oauth.ts:
 * /api/oauth/authorize/complete bloqueia qualquer client que não esteja
 * "approved".
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { listClients, setClientStatus } from "../../data/oauthClientsRepository";
import { logAdminAction } from "../../services/auditLog";
import type { AuthenticatedUser } from "../../middleware/auth";

function denied(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

const DENIED_MESSAGE = "Só superadministradores podem gerenciar clients OAuth/MCP.";

export function registerConexoesMcpTools(server: McpServer, user: AuthenticatedUser): void {
  server.registerTool(
    "listar_clientes_mcp_pendentes",
    {
      title: "Listar clients OAuth/MCP pendentes de aprovação (só superadmin)",
      description:
        "Lista todos os clients OAuth que já se registraram (DCR) neste servidor — aprovados e pendentes. " +
        "Um client fica 'pending' quando alguma redirect_uri dele não é de um domínio conhecido " +
        "(Claude, ChatGPT, Grok) e precisa de aprovação manual antes de conseguir autorizar. Restrito a superadministradores.",
      inputSchema: {
        apenasPendentes: z.boolean().optional().describe("Se true, mostra só os pendentes (padrão: mostra todos)."),
      },
    },
    async ({ apenasPendentes }) => {
      if (!user.isSuperAdmin) return denied(DENIED_MESSAGE);
      const clients = await listClients();
      const filtered = apenasPendentes ? clients.filter((c) => c.status === "pending") : clients;
      return { content: [{ type: "text", text: JSON.stringify(filtered, null, 2) }] };
    }
  );

  server.registerTool(
    "aprovar_cliente_mcp",
    {
      title: "Aprovar um client OAuth/MCP pendente (só superadmin)",
      description:
        "Aprova um client OAuth pendente, liberando-o pra completar o fluxo de autorização. Confira o client_name " +
        "e TODAS as redirect_uris antes de aprovar — aprovar um client malicioso equivale a dar acesso administrativo " +
        "completo pra quem o controla. Restrito a superadministradores.",
      inputSchema: {
        clientId: z.string().describe("client_id do client a aprovar (ver listar_clientes_mcp_pendentes)."),
      },
    },
    async ({ clientId }) => {
      if (!user.isSuperAdmin) return denied(DENIED_MESSAGE);
      const updated = await setClientStatus(clientId, "approved", user.email);
      if (!updated) return denied("Client não encontrado.");

      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "update",
        entityType: "oauthClient",
        entityId: clientId,
        after: { status: "approved", clientName: updated.clientName, redirectUris: updated.redirectUris },
      });

      return { content: [{ type: "text", text: JSON.stringify(updated, null, 2) }] };
    }
  );

  server.registerTool(
    "rejeitar_cliente_mcp",
    {
      title: "Rejeitar (manter bloqueado) um client OAuth/MCP pendente (só superadmin)",
      description:
        "Marca um client pendente como rejeitado — ele continua existindo no registro mas nunca completa a " +
        "autorização. Use quando um client pendente parece suspeito/phishing. Restrito a superadministradores.",
      inputSchema: {
        clientId: z.string().describe("client_id do client a rejeitar."),
      },
    },
    async ({ clientId }) => {
      if (!user.isSuperAdmin) return denied(DENIED_MESSAGE);
      const updated = await setClientStatus(clientId, "pending", user.email);
      if (!updated) return denied("Client não encontrado.");

      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "update",
        entityType: "oauthClient",
        entityId: clientId,
        after: { status: "rejected_kept_pending", clientName: updated.clientName, redirectUris: updated.redirectUris },
      });

      return { content: [{ type: "text", text: JSON.stringify(updated, null, 2) }] };
    }
  );
}
