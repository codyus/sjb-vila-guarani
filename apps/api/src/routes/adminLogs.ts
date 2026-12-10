/**
 * GET /api/admin/logs — consulta o log de auditoria no Cloud Logging
 * (ver services/auditLog.ts) com paginação e filtros básicos. Nunca
 * lê de Firestore/disco: os logs são a própria fonte de verdade,
 * retidos pelo Cloud Logging conforme a política padrão do projeto.
 */
import { Router } from "express";
import { Logging } from "@google-cloud/logging";
import { requireAuth, requireSuperAdmin } from "../middleware/auth";
import { AUDIT_LOG_NAME } from "../services/auditLog";

const router = Router();

const logging = new Logging({
  projectId: process.env.FIREBASE_PROJECT_ID ?? "paroquia-sbj-vila-guarani",
});

interface LogFilters {
  actor?: string;
  entityType?: string;
  from?: string; // ISO date
  to?: string; // ISO date
}

function buildFilter(logName: string, filters: LogFilters): string {
  const parts = [`logName="${logName}"`];
  if (filters.actor) parts.push(`jsonPayload.actor="${filters.actor}"`);
  if (filters.entityType) parts.push(`jsonPayload.entityType="${filters.entityType}"`);
  if (filters.from) parts.push(`timestamp>="${filters.from}"`);
  if (filters.to) parts.push(`timestamp<="${filters.to}"`);
  return parts.join(" AND ");
}

/**
 * Query params: pageSize (máx 100, padrão 25), pageToken (paginação
 * do Cloud Logging), actor, entityType, from, to (ISO 8601).
 */
router.get("/", requireAuth, requireSuperAdmin, async (req, res) => {
  const pageSize = Math.min(Number(req.query.pageSize) || 25, 100);
  const pageToken = typeof req.query.pageToken === "string" ? req.query.pageToken : undefined;

  const [projectId] = await logging.auth.getProjectId().then((id) => [id]).catch(() => [
    process.env.FIREBASE_PROJECT_ID ?? "paroquia-sbj-vila-guarani",
  ]);
  const logFullName = `projects/${projectId}/logs/${encodeURIComponent(AUDIT_LOG_NAME)}`;

  const filter = buildFilter(logFullName, {
    actor: typeof req.query.actor === "string" ? req.query.actor : undefined,
    entityType: typeof req.query.entityType === "string" ? req.query.entityType : undefined,
    from: typeof req.query.from === "string" ? req.query.from : undefined,
    to: typeof req.query.to === "string" ? req.query.to : undefined,
  });

  try {
    const [entries, , apiResponse] = await logging.getEntries({
      filter,
      orderBy: "timestamp desc",
      pageSize,
      pageToken,
    });

    res.json({
      entries: entries.map((entry) => ({
        timestamp: entry.metadata.timestamp,
        insertId: entry.metadata.insertId,
        severity: entry.metadata.severity,
        payload: entry.data,
      })),
      nextPageToken: (apiResponse as { nextPageToken?: string } | undefined)?.nextPageToken ?? null,
    });
  } catch (error) {
    console.error("Falha ao consultar o log de auditoria:", error);
    res.status(500).json({ error: "Falha ao consultar o log de auditoria" });
  }
});

export default router;
