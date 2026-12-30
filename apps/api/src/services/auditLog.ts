/**
 * Log de auditoria das ações administrativas, via Google Cloud
 * Logging — não persiste em Firestore nem em disco (o Cloud Run roda
 * containers efêmeros). Cada chamada de escrita do admin grava uma
 * entrada estruturada no log dedicado (ver AUDIT_LOG_NAME), e a tela
 * /admin/logs lê de volta via `entries.list` (ver routes/adminLogs.ts).
 */
import { Logging } from "@google-cloud/logging";
import type { AdminRole } from "../middleware/auth";

export const AUDIT_LOG_NAME = process.env.ADMIN_AUDIT_LOG_NAME ?? "admin-audit-log";

const logging = new Logging({
  projectId: process.env.FIREBASE_PROJECT_ID ?? "paroquia-sbj-vila-guarani",
});
const log = logging.log(AUDIT_LOG_NAME);

export interface AdminActionLog {
  actor: string;
  role: AdminRole | undefined;
  /** IP do cliente que executou a ação (ver middleware/auth.ts). */
  ip?: string;
  action: "create" | "update" | "delete" | "hide" | "reorder" | "publish" | "unpublish";
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
}

/**
 * Registra uma ação administrativa de escrita no Cloud Logging.
 * Nunca lança: uma falha ao logar não deve impedir a ação em si
 * (já foi concluída no Firestore/GCS quando isso é chamado).
 */
export async function logAdminAction(entry: AdminActionLog): Promise<void> {
  try {
    const metadata = {
      resource: { type: "global" },
      severity: "NOTICE" as const,
    };
    const jsonPayload = {
      actor: entry.actor,
      role: entry.role ?? null,
      ip: entry.ip ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      before: entry.before ?? null,
      after: entry.after ?? null,
    };
    await log.write(log.entry(metadata, jsonPayload));
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("Falha ao gravar log de auditoria (ação já foi aplicada):", error);
  }
}
