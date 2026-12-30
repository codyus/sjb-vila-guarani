/**
 * Tools MCP administrativas para o CRUD de `sacramentos` — espelham
 * 1:1 as rotas REST de routes/adminSacramentos.ts, reaproveitando as
 * MESMAS funções de repositório e as MESMAS regras de permissão
 * (admin/superadmin). Toda mutação grava no log de auditoria com o
 * e-mail do usuário real por trás do token MCP.
 *
 * Em caso de permissão insuficiente, a tool retorna isError (não
 * lança) — assim o agente recebe uma mensagem clara em vez de um erro
 * de transporte.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  createSacramento,
  deleteSacramento,
  getSacramentoDoc,
  listAllSacramentos,
  reorderSacramentos,
  seedSacramentosFromStatic,
  updateSacramento,
} from "../../data/sacramentosRepository";
import { logAdminAction } from "../../services/auditLog";
import { hasUpdateConflict } from "../../services/optimisticConcurrency";
import type { AuthenticatedUser } from "../../middleware/auth";

function denied(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

/** Registra as tools de gestão de sacramentos no servidor MCP admin, para o usuário já autenticado por requireMcpAuth. */
export function registerSacramentosTools(server: McpServer, user: AuthenticatedUser): void {
  server.registerTool(
    "listar_sacramentos",
    {
      title: "Listar sacramentos (inclusive ocultos)",
      description:
        "Lista todos os sacramentos cadastrados na coleção administrável, inclusive os ocultos da página " +
        "pública — equivalente à tela de gestão. Requer papel admin ou superadmin.",
      inputSchema: {},
    },
    async () => {
      if (!user.isAdmin) return denied("Acesso restrito a administradores.");
      const sacramentos = await seedSacramentosFromStatic();
      return { content: [{ type: "text", text: JSON.stringify(sacramentos, null, 2) }] };
    }
  );

  server.registerTool(
    "criar_sacramento",
    {
      title: "Criar um sacramento",
      description: "Cria um sacramento novo (entra no fim da ordem). Requer papel admin ou superadmin.",
      inputSchema: {
        nome: z.string().min(1).describe("Nome do sacramento."),
        slug: z.string().min(1).describe("Slug único usado na URL pública."),
        descricao: z.string().min(1).describe("Descrição do sacramento."),
        requisitos: z
          .array(z.string())
          .optional()
          .describe("Lista de requisitos/documentos necessários (opcional)."),
      },
    },
    async ({ nome, slug, descricao, requisitos }) => {
      if (!user.isAdmin) return denied("Acesso restrito a administradores.");

      const created = await createSacramento({
        nome: nome.trim(),
        slug: slug.trim(),
        descricao: descricao.trim(),
        requisitos: (requisitos ?? []).map((r) => r.trim()).filter(Boolean),
        updatedBy: user.email,
      });

      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "create",
        entityType: "sacramento",
        entityId: created.id,
        after: created,
      });

      return { content: [{ type: "text", text: JSON.stringify(created, null, 2) }] };
    }
  );

  server.registerTool(
    "editar_sacramento",
    {
      title: "Editar um sacramento",
      description:
        "Edita nome/slug/descrição/requisitos e/ou alterna visibilidade de um sacramento existente. Requer " +
        "papel admin ou superadmin. Use expectedUpdatedAt (capturado ao listar/ler o item) para evitar " +
        "sobrescrever uma edição concorrente de outra pessoa.",
      inputSchema: {
        id: z.string().min(1).describe("Id do sacramento a editar."),
        nome: z.string().min(1).optional().describe("Novo nome (opcional)."),
        slug: z.string().min(1).optional().describe("Novo slug (opcional)."),
        descricao: z.string().min(1).optional().describe("Nova descrição (opcional)."),
        requisitos: z.array(z.string()).optional().describe("Nova lista de requisitos (opcional)."),
        hidden: z.boolean().optional().describe("true para ocultar da página pública, false para exibir."),
        expectedUpdatedAt: z
          .string()
          .optional()
          .describe("updatedAt esperado (ISO), para detectar edição concorrente."),
      },
    },
    async ({ id, nome, slug, descricao, requisitos, hidden, expectedUpdatedAt }) => {
      if (!user.isAdmin) return denied("Acesso restrito a administradores.");

      const before = await getSacramentoDoc(id);
      if (!before) return denied("Sacramento não encontrado.");

      if (hasUpdateConflict(before.updatedAt, expectedUpdatedAt)) {
        return denied(
          "Conflito: este sacramento foi atualizado por outra pessoa desde a última leitura. " +
            "Dados atuais: " +
            JSON.stringify(before, null, 2)
        );
      }

      const updated = await updateSacramento(
        id,
        {
          ...(nome !== undefined ? { nome: nome.trim() } : {}),
          ...(slug !== undefined ? { slug: slug.trim() } : {}),
          ...(descricao !== undefined ? { descricao: descricao.trim() } : {}),
          ...(requisitos !== undefined
            ? { requisitos: requisitos.map((r) => r.trim()).filter(Boolean) }
            : {}),
          ...(hidden !== undefined ? { hidden } : {}),
        },
        user.email
      );

      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: hidden !== undefined && Object.keys({ nome, slug, descricao, requisitos, hidden }).filter((k) => (({ nome, slug, descricao, requisitos, hidden } as Record<string, unknown>)[k] !== undefined)).length === 1 ? "hide" : "update",
        entityType: "sacramento",
        entityId: id,
        before,
        after: updated,
      });

      return { content: [{ type: "text", text: JSON.stringify(updated, null, 2) }] };
    }
  );

  server.registerTool(
    "reordenar_sacramentos",
    {
      title: "Reordenar todos os sacramentos",
      description:
        "Reordena a lista inteira de sacramentos de acordo com a sequência de ids informada. Requer papel " +
        "admin ou superadmin.",
      inputSchema: {
        orderedIds: z.array(z.string()).min(1).describe("Ids dos sacramentos, na nova ordem desejada."),
      },
    },
    async ({ orderedIds }) => {
      if (!user.isAdmin) return denied("Acesso restrito a administradores.");

      const before = await listAllSacramentos();
      const after = await reorderSacramentos(orderedIds);

      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "reorder",
        entityType: "sacramento",
        entityId: "all",
        before: before.map((s) => ({ id: s.id, order: s.order })),
        after: after.map((s) => ({ id: s.id, order: s.order })),
      });

      return { content: [{ type: "text", text: JSON.stringify(after, null, 2) }] };
    }
  );

  server.registerTool(
    "remover_sacramento",
    {
      title: "Excluir um sacramento (só superadmin)",
      description:
        "Exclui permanentemente um sacramento. Ação irreversível, restrita a superadministradores.",
      inputSchema: {
        id: z.string().min(1).describe("Id do sacramento a excluir."),
      },
    },
    async ({ id }) => {
      if (!user.isSuperAdmin) return denied("Acesso restrito a superadministradores.");

      const before = await getSacramentoDoc(id);
      if (!before) return denied("Sacramento não encontrado.");

      await deleteSacramento(id);

      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "delete",
        entityType: "sacramento",
        entityId: id,
        before,
      });

      return { content: [{ type: "text", text: JSON.stringify({ ok: true }, null, 2) }] };
    }
  );
}
