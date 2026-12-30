/**
 * Tools MCP administrativas para a página de Missa Presencial — mesmo
 * repositório e mesmas regras de permissão (admin) da rota REST
 * equivalente em routes/adminMissaPresencial.ts (GET / e PUT /, ambos
 * só requireAdmin).
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  getMissaPresencialConfig,
  setMissaPresencialConfig,
  type MissaPresencialConfig,
  type MissaPresencialGroup,
} from "../../data/missaPresencialRepository";
import { sanitizePostHtml } from "../../services/postHtml";
import { logAdminAction } from "../../services/auditLog";
import { hasUpdateConflict } from "../../services/optimisticConcurrency";
import type { AuthenticatedUser } from "../../middleware/auth";

function denied(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

const groupSchema = z.object({
  id: z.string().min(1).describe("Id do grupo."),
  title: z.string().min(1).describe("Título do grupo."),
  subtitle: z.string().describe("Subtítulo do grupo."),
  contentHtml: z.string().describe("Conteúdo HTML do grupo (será sanitizado)."),
  order: z.number().describe("Ordem de exibição do grupo."),
  hidden: z.boolean().describe("Se o grupo está oculto."),
});

function normalize(input: {
  title: string;
  introHtml: string;
  groups: z.infer<typeof groupSchema>[];
}): MissaPresencialConfig {
  const groups: MissaPresencialGroup[] = input.groups
    .map((group) => ({
      id: group.id.trim(),
      title: group.title.trim(),
      subtitle: group.subtitle.trim(),
      contentHtml: sanitizePostHtml(group.contentHtml),
      order: group.order,
      hidden: group.hidden,
    }))
    .sort((a, b) => a.order - b.order)
    .map((group, index) => ({ ...group, order: index }));

  return {
    id: "missa-presencial",
    title: input.title.trim(),
    introHtml: sanitizePostHtml(input.introHtml),
    groups,
  };
}

/** Registra as tools de Missa Presencial no servidor MCP admin, reaproveitando as regras da rota REST. */
export function registerMissaPresencialTools(server: McpServer, user: AuthenticatedUser): void {
  server.registerTool(
    "ver_missa_presencial",
    {
      title: "Ver configuração da página de Missa Presencial",
      description:
        "Retorna o conteúdo atual da página de Missa Presencial (título, introdução e grupos). Restrito a administradores.",
      inputSchema: {},
    },
    async () => {
      if (!user.isAdmin) return denied("Acesso restrito a administradores.");
      const config = await getMissaPresencialConfig();
      return { content: [{ type: "text", text: JSON.stringify(config, null, 2) }] };
    }
  );

  server.registerTool(
    "editar_missa_presencial",
    {
      title: "Editar configuração da página de Missa Presencial",
      description:
        "Sobrescreve o conteúdo da página de Missa Presencial (título, introdução e grupos). Restrito a administradores.",
      inputSchema: {
        title: z.string().min(1).describe("Título da página."),
        introHtml: z.string().describe("HTML de introdução (será sanitizado)."),
        groups: z.array(groupSchema).describe("Lista de grupos da página."),
        expectedUpdatedAt: z
          .string()
          .optional()
          .describe("updatedAt esperado, para evitar sobrescrever uma edição concorrente."),
      },
    },
    async ({ title, introHtml, groups, expectedUpdatedAt }) => {
      if (!user.isAdmin) return denied("Acesso restrito a administradores.");

      const before = await getMissaPresencialConfig();
      if (hasUpdateConflict(before.updatedAt, expectedUpdatedAt)) {
        return denied(
          `Conflito: o conteúdo foi alterado por outra pessoa depois que você carregou. Estado atual: ${JSON.stringify(
            before,
            null,
            2
          )}`
        );
      }

      const config = normalize({ title, introHtml, groups });
      await setMissaPresencialConfig(config, user.email);
      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "update",
        entityType: "missaPresencial",
        entityId: config.id,
        before,
        after: config,
      });
      const after = await getMissaPresencialConfig();
      return { content: [{ type: "text", text: JSON.stringify(after, null, 2) }] };
    }
  );
}
