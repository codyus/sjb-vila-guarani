/**
 * Servidor MCP ADMINISTRATIVO — exposto em /mcp/admin, protegido por
 * requireMcpAuth (access token do nosso servidor OAuth, não o ID
 * token do Firebase). Ao contrário de mcp/server.ts (público,
 * somente leitura), aqui as tools operam dados internos do admin
 * reaproveitando as MESMAS funções de repositório e as MESMAS regras
 * de permissão (admin/superadmin) que as rotas REST — inclusive
 * grava no log de auditoria com o e-mail do usuário real por trás do
 * token, não um client_id genérico.
 *
 * Em caso de permissão insuficiente, a tool retorna isError (não
 * lança) — assim o agente recebe uma mensagem clara em vez de um erro
 * de transporte.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  addMensagem,
  createAtendimento,
  encerrarAtendimento,
  getAtendimento,
  listAtendimentos,
  marcarVistoPorSuperadmin,
} from "../data/atendimentosRepository";
import { logAdminAction } from "../services/auditLog";
import { registerNoticiasTools } from "./tools/noticias";
import { registerHomeTools } from "./tools/home";
import { registerPastoraisTools } from "./tools/pastorais";
import { registerSacramentosTools } from "./tools/sacramentos";
import { registerMissaPresencialTools } from "./tools/missaPresencial";
import { registerContatosTools } from "./tools/contatos";
import { registerUsuariosTools } from "./tools/usuarios";
import { registerLogsTools } from "./tools/logs";
import { registerConexoesMcpTools } from "./tools/conexoesMcp";
import type { AuthenticatedUser } from "../middleware/auth";

function denied(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

/** Uma instância por conexão, igual ao servidor público — recebe o usuário já autenticado pelo requireMcpAuth. */
export function createAdminMcpServer(user: AuthenticatedUser): McpServer {
  const server = new McpServer({
    name: "sjb-vila-guarani-admin",
    version: "1.0.0",
    title: "Administração — Paróquia São João Batista da Vila Guarani",
  });

  server.registerTool(
    "listar_atendimentos",
    {
      title: "Listar atendimentos (chamados internos)",
      description:
        "Lista os chamados internos administrativos abertos no sistema de atendimentos. Superadmin vê todos; " +
        "admin comum só os que ele mesmo abriu.",
      inputSchema: {},
    },
    async () => {
      const itens = await listAtendimentos(user.isSuperAdmin ? {} : { apenasCriadoPor: user.email });
      return { content: [{ type: "text", text: JSON.stringify(itens, null, 2) }] };
    }
  );

  server.registerTool(
    "criar_atendimento",
    {
      title: "Abrir um atendimento (chamado interno)",
      description: "Abre um novo chamado interno administrativo (qualquer admin logado pode abrir).",
      inputSchema: {
        titulo: z.string().min(1).describe("Título curto do chamado."),
        descricao: z.string().min(1).describe("Descrição detalhada do que precisa ser feito/corrigido."),
      },
    },
    async ({ titulo, descricao }) => {
      const created = await createAtendimento({
        titulo,
        descricao,
        criadoPor: user.email,
        criadoPorRole: user.role,
      });
      await logAdminAction({
        actor: user.email,
        role: user.role,
        action: "create",
        entityType: "atendimento",
        entityId: created.id,
        after: { titulo, descricao },
      });
      return { content: [{ type: "text", text: JSON.stringify(created, null, 2) }] };
    }
  );

  server.registerTool(
    "responder_atendimento",
    {
      title: "Responder um atendimento (só superadmin)",
      description: "Adiciona uma atualização/resposta a um chamado aberto. Restrito a superadministradores.",
      inputSchema: {
        id: z.string().describe("Id do atendimento."),
        texto: z.string().min(1).describe("Texto da resposta/atualização."),
      },
    },
    async ({ id, texto }) => {
      if (!user.isSuperAdmin) return denied("Só superadministradores podem responder atendimentos.");
      const atendimento = await getAtendimento(id);
      if (!atendimento) return denied("Atendimento não encontrado.");
      if (atendimento.status !== "aberto") return denied("Este atendimento já está encerrado.");

      await marcarVistoPorSuperadmin(id);
      const updated = await addMensagem(id, {
        autor: user.email,
        autorRole: user.role,
        texto,
        criadoEm: new Date().toISOString(),
      });
      await logAdminAction({
        actor: user.email,
        role: user.role,
        action: "update",
        entityType: "atendimento",
        entityId: id,
        after: { mensagem: texto },
      });
      return { content: [{ type: "text", text: JSON.stringify(updated, null, 2) }] };
    }
  );

  server.registerTool(
    "encerrar_atendimento",
    {
      title: "Encerrar um atendimento (só superadmin)",
      description: "Encerra um chamado aberto com uma mensagem final de como foi resolvido. Restrito a superadministradores.",
      inputSchema: {
        id: z.string().describe("Id do atendimento."),
        mensagem: z.string().min(1).describe("Mensagem final explicando como o chamado foi resolvido."),
      },
    },
    async ({ id, mensagem }) => {
      if (!user.isSuperAdmin) return denied("Só superadministradores podem encerrar atendimentos.");
      const updated = await encerrarAtendimento(id, {
        encerradoPor: user.email,
        encerradoPorRole: user.role,
        mensagem,
      });
      if (!updated) return denied("Atendimento não encontrado.");
      await logAdminAction({
        actor: user.email,
        role: user.role,
        action: "update",
        entityType: "atendimento",
        entityId: id,
        after: { status: "encerrado", mensagemEncerramento: mensagem },
      });
      return { content: [{ type: "text", text: JSON.stringify(updated, null, 2) }] };
    }
  );

  registerNoticiasTools(server, user);

  registerHomeTools(server, user);

  registerPastoraisTools(server, user);

  registerSacramentosTools(server, user);

  registerMissaPresencialTools(server, user);

  registerContatosTools(server, user);

  registerUsuariosTools(server, user);

  registerLogsTools(server, user);

  registerConexoesMcpTools(server, user);

  return server;
}
