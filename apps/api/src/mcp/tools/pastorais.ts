/**
 * Tools MCP administrativas para a coleção `pastorais` (espelham as
 * rotas de routes/adminPastorais.ts). Reaproveitam as MESMAS funções
 * de repositório e as MESMAS regras de permissão (admin/superadmin)
 * que a API REST — inclusive gravam no log de auditoria com o e-mail
 * do usuário real por trás do token. Em caso de permissão
 * insuficiente, a tool retorna isError (não lança).
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  createPastoral,
  deletePastoral,
  getPastoralDoc,
  listAllPastorais,
  reorderPastorais,
  seedPastoraisFromExtracted,
  updatePastoral,
} from "../../data/pastoraisRepository";
import { logAdminAction } from "../../services/auditLog";
import { hasUpdateConflict } from "../../services/optimisticConcurrency";
import type { AuthenticatedUser } from "../../middleware/auth";

function denied(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

/** Registra as tools de gestão de pastorais no servidor MCP administrativo. */
export function registerPastoraisTools(server: McpServer, user: AuthenticatedUser): void {
  server.registerTool(
    "listar_pastorais",
    {
      title: "Listar pastorais (inclusive ocultas)",
      description:
        "Lista todas as pastorais cadastradas, inclusive as ocultas, para a tela de gestão. " +
        "Na primeira vez (coleção vazia) importa os dados legados do site antigo.",
      inputSchema: {},
    },
    async () => {
      const pastorais = await seedPastoraisFromExtracted();
      return { content: [{ type: "text", text: JSON.stringify(pastorais, null, 2) }] };
    }
  );

  server.registerTool(
    "criar_pastoral",
    {
      title: "Criar uma pastoral",
      description: "Cria uma pastoral nova, que entra no fim da ordem de exibição.",
      inputSchema: {
        title: z.string().min(1).describe("Título da pastoral."),
        summary: z.string().min(1).describe("Resumo/descrição da pastoral."),
        subtitle: z.string().optional().describe("Subtítulo opcional."),
      },
    },
    async ({ title, summary, subtitle }) => {
      const created = await createPastoral({
        title: title.trim(),
        summary: summary.trim(),
        subtitle: subtitle?.trim() || undefined,
      });

      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "create",
        entityType: "pastoral",
        entityId: created.id,
        after: created,
      });

      return { content: [{ type: "text", text: JSON.stringify(created, null, 2) }] };
    }
  );

  server.registerTool(
    "editar_pastoral",
    {
      title: "Editar uma pastoral",
      description:
        "Edita título/subtítulo/resumo e/ou alterna a visibilidade (hidden) de uma pastoral existente. " +
        "Use expectedUpdatedAt (valor de updatedAt vindo de listar_pastorais) para evitar sobrescrever uma edição concorrente.",
      inputSchema: {
        id: z.string().min(1).describe("Id da pastoral."),
        title: z.string().min(1).optional().describe("Novo título (não pode ser vazio se informado)."),
        subtitle: z.string().optional().describe("Novo subtítulo."),
        summary: z.string().min(1).optional().describe("Novo resumo (não pode ser vazio se informado)."),
        hidden: z.boolean().optional().describe("Oculta (true) ou exibe (false) a pastoral."),
        expectedUpdatedAt: z
          .string()
          .optional()
          .describe("updatedAt esperado, para detectar conflito de edição concorrente."),
      },
    },
    async ({ id, title, subtitle, summary, hidden, expectedUpdatedAt }) => {
      const before = await getPastoralDoc(id);
      if (!before) return denied("Pastoral não encontrada.");

      if (hasUpdateConflict(before.updatedAt, expectedUpdatedAt)) {
        return denied(
          "Conflito: a pastoral foi atualizada por outra pessoa desde a última leitura. Chame listar_pastorais novamente antes de editar."
        );
      }

      const somenteHidden =
        hidden !== undefined && title === undefined && subtitle === undefined && summary === undefined;

      const updated = await updatePastoral(
        id,
        {
          ...(title !== undefined ? { title: title.trim() } : {}),
          ...(summary !== undefined ? { summary: summary.trim() } : {}),
          ...(subtitle !== undefined ? { subtitle: subtitle.trim() } : {}),
          ...(hidden !== undefined ? { hidden } : {}),
        },
        user.email
      );

      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: somenteHidden ? "hide" : "update",
        entityType: "pastoral",
        entityId: id,
        before,
        after: updated,
      });

      return { content: [{ type: "text", text: JSON.stringify(updated, null, 2) }] };
    }
  );

  server.registerTool(
    "reordenar_pastorais",
    {
      title: "Reordenar a lista inteira de pastorais",
      description:
        "Define a nova ordem de exibição de todas as pastorais a partir da lista completa de ids na ordem desejada.",
      inputSchema: {
        orderedIds: z.array(z.string().min(1)).describe("Todos os ids das pastorais, na nova ordem desejada."),
      },
    },
    async ({ orderedIds }) => {
      const before = await listAllPastorais();
      const after = await reorderPastorais(orderedIds);

      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "reorder",
        entityType: "pastoral",
        entityId: "all",
        before: before.map((p) => ({ id: p.id, order: p.order })),
        after: after.map((p) => ({ id: p.id, order: p.order })),
      });

      return { content: [{ type: "text", text: JSON.stringify(after, null, 2) }] };
    }
  );

  server.registerTool(
    "remover_pastoral",
    {
      title: "Excluir uma pastoral (só superadmin)",
      description: "Exclui uma pastoral definitivamente. Ação irreversível, restrita a superadministradores.",
      inputSchema: {
        id: z.string().min(1).describe("Id da pastoral a excluir."),
      },
    },
    async ({ id }) => {
      if (!user.isSuperAdmin) return denied("Só superadministradores podem excluir pastorais.");

      const before = await getPastoralDoc(id);
      if (!before) return denied("Pastoral não encontrada.");

      await deletePastoral(id);

      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "delete",
        entityType: "pastoral",
        entityId: id,
        before,
      });

      return { content: [{ type: "text", text: JSON.stringify({ ok: true }, null, 2) }] };
    }
  );
}
