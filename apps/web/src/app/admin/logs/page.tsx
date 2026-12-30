"use client";

import { useEffect, useMemo, useState } from "react";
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

interface LogFiltersState {
  search: string;
  action: string;
  from: string; // yyyy-mm-dd
  to: string; // yyyy-mm-dd
}

const EMPTY_FILTERS: LogFiltersState = { search: "", action: "", from: "", to: "" };

function buildQuery(filters: LogFiltersState, pageToken?: string): string {
  const params = new URLSearchParams();
  if (filters.search.trim()) params.set("search", filters.search.trim());
  if (filters.action) params.set("action", filters.action);
  if (filters.from) params.set("from", `${filters.from}T00:00:00.000Z`);
  if (filters.to) params.set("to", `${filters.to}T23:59:59.999Z`);
  if (pageToken) params.set("pageToken", pageToken);
  const query = params.toString();
  return query ? `?${query}` : "";
}

/**
 * Barra de filtros: busca livre (texto), intervalo de datas e tipo de
 * log (ação). Debounce de 400ms no texto pra não disparar uma
 * requisição a cada tecla; os outros campos filtram na hora — pedido
 * do Alexandre em 30/12/2026.
 */
function LogsFilterBar({
  filters,
  onChange,
  onClear,
}: {
  filters: LogFiltersState;
  onChange: (next: LogFiltersState) => void;
  onClear: () => void;
}) {
  const [searchDraft, setSearchDraft] = useState(filters.search);

  useEffect(() => {
    const handle = setTimeout(() => {
      if (searchDraft !== filters.search) onChange({ ...filters, search: searchDraft });
    }, 400);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchDraft]);

  const hasActiveFilters = filters.search || filters.action || filters.from || filters.to;

  return (
    <div className={styles.filterBar}>
      <div className={styles.filterField}>
        <label htmlFor="logs-search" className={styles.filterLabel}>Buscar</label>
        <input
          id="logs-search"
          type="search"
          className={styles.filterInput}
          placeholder="Ator, tipo, id, ação..."
          value={searchDraft}
          onChange={(event) => setSearchDraft(event.target.value)}
        />
      </div>
      <div className={styles.filterField}>
        <label htmlFor="logs-type" className={styles.filterLabel}>Tipo de log</label>
        <select
          id="logs-type"
          className={styles.filterSelect}
          value={filters.action}
          onChange={(event) => onChange({ ...filters, action: event.target.value })}
        >
          <option value="">Todos</option>
          {Object.entries(ACTION_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>
      <div className={styles.filterField}>
        <label htmlFor="logs-from" className={styles.filterLabel}>De</label>
        <input
          id="logs-from"
          type="date"
          className={styles.filterInput}
          value={filters.from}
          max={filters.to || undefined}
          onChange={(event) => onChange({ ...filters, from: event.target.value })}
        />
      </div>
      <div className={styles.filterField}>
        <label htmlFor="logs-to" className={styles.filterLabel}>Até</label>
        <input
          id="logs-to"
          type="date"
          className={styles.filterInput}
          value={filters.to}
          min={filters.from || undefined}
          onChange={(event) => onChange({ ...filters, to: event.target.value })}
        />
      </div>
      {hasActiveFilters && (
        <button
          type="button"
          className={styles.filterClear}
          onClick={() => {
            setSearchDraft("");
            onClear();
          }}
        >
          Limpar filtros
        </button>
      )}
    </div>
  );
}

export default function AdminLogsPage() {
  const { user, loading, isAdmin, isSuperAdmin } = useAdminAuth();
  const router = useRouter();
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [fetching, setFetching] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [filters, setFilters] = useState<LogFiltersState>(EMPTY_FILTERS);

  useEffect(() => {
    if (!loading && (!user || isAdmin === false)) router.replace("/admin/login");
  }, [loading, user, isAdmin, router]);

  // Refaz a busca do zero sempre que os filtros mudam.
  useEffect(() => {
    if (!user || isSuperAdmin !== true) return;
    let cancelled = false;
    setFetching(true);
    setError(null);
    void user
      .getIdToken()
      .then((token) =>
        fetch(`${API_URL}/api/admin/logs${buildQuery(filters)}`, { headers: { Authorization: `Bearer ${token}` } })
      )
      .then(async (response) => {
        if (!response.ok) throw new Error("Falha ao carregar logs");
        const body = (await response.json()) as { logs?: LogEntry[]; entries?: LogEntry[]; nextPageToken?: string | null };
        if (cancelled) return;
        setLogs(body.logs ?? body.entries ?? []);
        setNextPageToken(body.nextPageToken ?? null);
      })
      .catch(() => {
        if (!cancelled) setError("Não foi possível carregar os logs agora.");
      })
      .finally(() => {
        if (!cancelled) setFetching(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isSuperAdmin, filters.search, filters.action, filters.from, filters.to]);

  const loadMore = async () => {
    if (!user || !nextPageToken) return;
    setLoadingMore(true);
    try {
      const token = await user.getIdToken();
      const response = await fetch(`${API_URL}/api/admin/logs${buildQuery(filters, nextPageToken)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error("Falha ao carregar mais logs");
      const body = (await response.json()) as { logs?: LogEntry[]; entries?: LogEntry[]; nextPageToken?: string | null };
      setLogs((current) => [...current, ...(body.logs ?? body.entries ?? [])]);
      setNextPageToken(body.nextPageToken ?? null);
    } catch {
      setError("Não foi possível carregar mais logs agora.");
    } finally {
      setLoadingMore(false);
    }
  };

  const hasActiveFilters = useMemo(
    () => Boolean(filters.search || filters.action || filters.from || filters.to),
    [filters]
  );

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

      <LogsFilterBar
        filters={filters}
        onChange={setFilters}
        onClear={() => setFilters(EMPTY_FILTERS)}
      />

      {fetching ? (
        <AdminPageSkeleton showHeading={false} rows={5} />
      ) : (
        <>
          {error && <p className={styles.error}>{error}</p>}
          {!error && logs.length === 0 && (
            <div className={styles.emptyState}>
              {hasActiveFilters ? "Nenhum log encontrado para esses filtros." : "Nenhum log encontrado."}
            </div>
          )}
          {logs.length > 0 && (
            <div className={styles.list}>
              {logs.map((log, index) => (
                <LogCard key={`${log.timestamp ?? "log"}-${index}`} entry={log} />
              ))}
            </div>
          )}
          {nextPageToken && (
            <div className={styles.pagination}>
              <button
                type="button"
                className={styles.loadMoreButton}
                onClick={loadMore}
                disabled={loadingMore}
              >
                {loadingMore ? "Carregando..." : "Carregar mais"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
