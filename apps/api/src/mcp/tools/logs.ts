/**
 * Tool MCP de consulta ao log de auditoria (Cloud Logging). Espelha
 * GET /api/admin/logs de routes/adminLogs.ts, que no REST exige
 * requireSuperAdmin — por isso a checagem de user.isSuperAdmin aqui.
 * Somente leitura: não existe ação de escrita no log de auditoria.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Logging } from "@google-cloud/logging";
import { z } from "zod";
import { AUDIT_LOG_NAME } from "../../services/auditLog";
import type { AuthenticatedUser } from "../../middleware/auth";

const logging = new Logging({
  projectId: process.env.FIREBASE_PROJECT_ID ?? "paroquia-sbj-vila-guarani",
});

function escapeFilterValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

interface LogFilters {
  actor?: string;
  entityType?: string;
  action?: string;
  search?: string;
  from?: string;
  to?: string;
}

function buildFilter(logName: string, filters: LogFilters): string {
  const parts = [`logName="${logName}"`];
  if (filters.actor) parts.push(`jsonPayload.actor="${escapeFilterValue(filters.actor)}"`);
  if (filters.entityType) parts.push(`jsonPayload.entityType="${escapeFilterValue(filters.entityType)}"`);
  if (filters.action) parts.push(`jsonPayload.action="${escapeFilterValue(filters.action)}"`);
  if (filters.from) parts.push(`timestamp>="${filters.from}"`);
  if (filters.to) parts.push(`timestamp<="${filters.to}"`);
  if (filters.search) {
    const term = escapeFilterValue(filters.search);
    const fields = ["actor", "entityType", "entityId", "action", "role"];
    const clause = fields.map((field) => `jsonPayload.${field}:"${term}"`).join(" OR ");
    parts.push(`(${clause})`);
  }
  return parts.join(" AND ");
}

function denied(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

export function registerLogsTools(server: McpServer, user: AuthenticatedUser): void {
  server.registerTool(
    "ver_logs_auditoria",
    {
      title: "Consultar o log de auditoria administrativo (só superadmin)",
      description:
        "Consulta o log de auditoria de todas as ações administrativas (criação/edição/remoção em qualquer área: " +
        "atendimentos, notícias, pastorais, sacramentos, usuários etc), com paginação e filtros. Somente leitura. " +
        "Restrito a superadministradores.",
      inputSchema: {
        pageSize: z.number().int().min(1).max(100).optional().describe("Máx 100, padrão 25."),
        pageToken: z.string().optional().describe("Token de paginação retornado pela consulta anterior."),
        actor: z.string().optional().describe("Filtrar por e-mail de quem fez a ação."),
        entityType: z.string().optional().describe("Filtrar por tipo de entidade (ex: post, adminUser, atendimento)."),
        action: z.string().optional().describe("Filtrar por tipo de ação (ex: create, update, delete)."),
        search: z.string().optional().describe("Busca livre (parcial, case-insensitive) em actor/entityType/entityId/action/role."),
        from: z.string().optional().describe("Data/hora inicial, ISO 8601."),
        to: z.string().optional().describe("Data/hora final, ISO 8601."),
      },
    },
    async ({ pageSize, pageToken, actor, entityType, action, search, from, to }) => {
      if (!user.isSuperAdmin) {
        return denied("Só superadministradores podem consultar o log de auditoria.");
      }

      const effectivePageSize = Math.min(pageSize ?? 25, 100);

      const [projectId] = await logging.auth
        .getProjectId()
        .then((id) => [id])
        .catch(() => [process.env.FIREBASE_PROJECT_ID ?? "paroquia-sbj-vila-guarani"]);
      const logFullName = `projects/${projectId}/logs/${encodeURIComponent(AUDIT_LOG_NAME)}`;

      const filter = buildFilter(logFullName, {
        actor,
        entityType,
        action,
        search: search?.trim() || undefined,
        from,
        to,
      });

      try {
        const [entries, , apiResponse] = await logging.getEntries({
          filter,
          orderBy: "timestamp desc",
          pageSize: effectivePageSize,
          pageToken,
        });

        const result = {
          entries: entries.map((entry) => ({
            timestamp: entry.metadata.timestamp,
            insertId: entry.metadata.insertId,
            severity: entry.metadata.severity,
            payload: entry.data,
          })),
          nextPageToken: (apiResponse as { nextPageToken?: string } | undefined)?.nextPageToken ?? null,
        };

        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      } catch (error) {
        return denied(`Falha ao consultar o log de auditoria: ${(error as Error).message}`);
      }
    }
  );
}
