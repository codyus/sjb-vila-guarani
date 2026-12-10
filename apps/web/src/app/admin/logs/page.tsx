"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAdminAuth } from "../AdminAuthContext";
import loginStyles from "../login/login.module.css";
import styles from "../admin-home.module.css";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";
type LogEntry = { timestamp?: string; severity?: string; payload?: unknown };

function messageFor(entry: LogEntry): string {
  if (typeof entry.payload === "string") return entry.payload;
  if (entry.payload && typeof entry.payload === "object") return JSON.stringify(entry.payload, null, 2);
  return "Sem mensagem";
}
export default function AdminLogsPage() {
  const { user, loading, isAdmin, isSuperAdmin } = useAdminAuth();
  const router = useRouter();
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (!loading && (!user || isAdmin === false)) router.replace("/admin/login"); }, [loading, user, isAdmin, router]);
  useEffect(() => {
    if (!user || isSuperAdmin !== true) return;
    void user.getIdToken().then((token) => fetch(`${API_URL}/api/admin/logs`, { headers: { Authorization: `Bearer ${token}` } })).then(async (response) => {
      if (!response.ok) throw new Error("Falha ao carregar logs");
      const body = await response.json() as { logs?: LogEntry[]; entries?: LogEntry[] };
      setLogs(body.logs ?? body.entries ?? []);
    }).catch(() => setError("Não foi possível carregar os logs agora."));
  }, [user, isSuperAdmin]);
  if (loading || !user || isSuperAdmin === null) return <div className={loginStyles.wrapper}>Carregando…</div>;
  if (!isSuperAdmin) return <div className={styles.wrapper} role="alert"><p className={styles.eyebrow}>Permissão necessária</p><h1 className={styles.title}>Acesso negado</h1><p className={styles.subtitle}>A tela de logs administrativos está disponível somente para superadministradores.</p><Link className={styles.permissionLink} href="/admin">Voltar ao início do admin</Link></div>;
  return <div className={styles.wrapper}><p className={styles.eyebrow}>Operação</p><h1 className={styles.title}>Logs administrativos</h1><p className={styles.subtitle}>Eventos recentes registrados pela API.</p>{error && <p className={styles.error}>{error}</p>}{!error && logs.length === 0 && <div className={styles.loading}>Nenhum log encontrado.</div>}{logs.map((log, index) => <article className={styles.logEntry} key={`${log.timestamp ?? "log"}-${index}`}><div><strong>{log.severity ?? "DEFAULT"}</strong><span>{log.timestamp ? new Date(log.timestamp).toLocaleString("pt-BR") : "Sem data"}</span></div><p>{messageFor(log)}</p></article>)}</div>;
}
