"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAdminAuth } from "../AdminAuthContext";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import JsonTree from "@/components/json-tree/JsonTree";
import styles from "./logs.module.css";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

interface LogPayload {
  actor?: string;
  role?: string;
  ip?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
}

type LogEntry = { timestamp?: string; severity?: string; payload?: unknown };

const ACTION_LABELS: Record<string, string> = {
  create: "Criado",
  update: "Atualizado",
  delete: "Excluído",
  hide: "Ocultado",
  publish: "Publicado",
  unpublish: "Despublicado",
  reorder: "Reordenado",
};

const ACTION_CLASS: Record<string, string> = {
  create: "actionCreate",
  update: "actionUpdate",
  delete: "actionDelete",
  hide: "actionHide",
  publish: "actionPublish",
  unpublish: "actionUnpublish",
  reorder: "actionReorder",
};

function parsePayload(raw: unknown): LogPayload {
  if (raw && typeof raw === "object") return raw as LogPayload;
  return {};
}

function formatTimestamp(value?: string): string {
  if (!value) return "Sem data";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium" }).format(date);
}

/**
 * Um card de entrada do log de auditoria: cabeçalho clicável com a
 * ação, o tipo/id do registro afetado, quem fez e quando; o corpo
 * (recolhido por padrão) mostra "antes"/"depois" lado a lado usando
 * <JsonTree> em vez de um JSON.stringify cru — pedido do Alexandre em
 * 29/12/2026 ("essas árvores deveriam ter algum facilitador pra gente
 * poder ler melhor esse conteúdo").
 */
function LogCard({ entry }: { entry: LogEntry }) {
  const [showRaw, setShowRaw] = useState(false);
  const payload = parsePayload(entry.payload);
  const action = payload.action ?? "default";
  const actionClass = styles[ACTION_CLASS[action] ?? "actionDefault"];
  const hasBefore = payload.before !== undefined && payload.before !== null;
  const hasAfter = payload.after !== undefined && payload.after !== null;

  return (
    <details className={styles.entry}>
      <summary className={styles.entryHead}>
        <span className={styles.chevron}>▸</span>
        <span className={`${styles.actionBadge} ${actionClass}`}>
          {ACTION_LABELS[action] ?? action}
        </span>
        <span>
          <span className={styles.entityLabel}>{payload.entityType ?? "—"}</span>
          {payload.entityId && <span className={styles.entityId}> · {payload.entityId}</span>}
        </span>
        <span className={styles.meta}>
          {payload.actor && <span className={styles.actor}>{payload.actor}</span>}
          {payload.ip && <span className={styles.ip} title="IP do cliente">{payload.ip}</span>}
          <span className={styles.timestamp}>{formatTimestamp(entry.timestamp)}</span>
        </span>
      </summary>
      <div className={styles.entryBody}>
        <div className={styles.diffGrid}>
          <div className={`${styles.diffColumn} ${styles.diffColumnBefore}`}>
            <span className={styles.diffColumnTitle}>Antes</span>
            {hasBefore ? <JsonTree value={payload.before} /> : <span className={styles.diffEmpty}>Sem registro anterior (criação)</span>}
          </div>
          <div className={`${styles.diffColumn} ${styles.diffColumnAfter}`}>
            <span className={styles.diffColumnTitle}>Depois</span>
            {hasAfter ? <JsonTree value={payload.after} /> : <span className={styles.diffEmpty}>Sem estado posterior (exclusão)</span>}
          </div>
        </div>
        <button type="button" className={styles.rawToggle} onClick={() => setShowRaw((v) => !v)}>
          {showRaw ? "Esconder JSON bruto" : "Ver JSON bruto"}
        </button>
        {showRaw && <pre className={styles.raw}>{JSON.stringify(entry.payload, null, 2)}</pre>}
      </div>
    </details>
  );
}

export default function AdminLogsPage() {
  const { user, loading, isAdmin, isSuperAdmin } = useAdminAuth();
  const router = useRouter();
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && (!user || isAdmin === false)) router.replace("/admin/login");
  }, [loading, user, isAdmin, router]);

  useEffect(() => {
    if (!user || isSuperAdmin !== true) return;
    setFetching(true);
    void user
      .getIdToken()
      .then((token) => fetch(`${API_URL}/api/admin/logs`, { headers: { Authorization: `Bearer ${token}` } }))
      .then(async (response) => {
        if (!response.ok) throw new Error("Falha ao carregar logs");
        const body = (await response.json()) as { logs?: LogEntry[]; entries?: LogEntry[] };
        setLogs(body.logs ?? body.entries ?? []);
      })
      .catch(() => setError("Não foi possível carregar os logs agora."))
      .finally(() => setFetching(false));
  }, [user, isSuperAdmin]);

  if (loading || !user || isSuperAdmin === null) return <AdminPageSkeleton />;

  if (!isSuperAdmin) {
    return (
      <div className={styles.wrapper} role="alert">
        <p className={styles.eyebrow}>Permissão necessária</p>
        <h1 className={styles.title}>Acesso negado</h1>
        <p className={styles.subtitle}>A tela de logs administrativos está disponível somente para superadministradores.</p>
        <Link className={styles.permissionLink} href="/admin">Voltar ao início do admin</Link>
      </div>
    );
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.headingRow}>
        <p className={styles.eyebrow}>Operação</p>
        <h1 className={styles.title}>Logs administrativos</h1>
        <p className={styles.subtitle}>
          Eventos recentes registrados pela API. Clique em um item para ver o que mudou
          (antes/depois); cada campo pode ser expandido ou recolhido individualmente.
        </p>
      </div>

      {fetching ? (
        <AdminPageSkeleton showHeading={false} rows={5} />
      ) : (
        <>
          {error && <p className={styles.error}>{error}</p>}
          {!error && logs.length === 0 && <div className={styles.emptyState}>Nenhum log encontrado.</div>}
          {logs.length > 0 && (
            <div className={styles.list}>
              {logs.map((log, index) => (
                <LogCard key={`${log.timestamp ?? "log"}-${index}`} entry={log} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
