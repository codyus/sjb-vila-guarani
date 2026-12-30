"use client";

/**
 * Lista as conexões MCP ativas (Claude, ChatGPT etc. autorizados a
 * operar o admin via /mcp/admin) e permite revogar na hora — item de
 * segurança: essas conexões agem como o usuário que autorizou, então
 * precisam ser visíveis e revogáveis a qualquer momento. Superadmin
 * vê todas; admin comum só as próprias.
 */
import { useCallback, useEffect, useState } from "react";
import { useAdminAuth } from "../AdminAuthContext";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import styles from "./conexoes-mcp.module.css";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

interface McpConnection {
  familyId: string;
  clientId: string;
  clientName: string;
  email: string;
  role: "admin" | "superadmin";
  createdAt: string;
  lastUsedAt: string | null;
}

function formatData(iso: string | null): string {
  if (!iso) return "Nunca usado";
  return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

export default function ConexoesMcpPage() {
  const { user, isSuperAdmin } = useAdminAuth();
  const [connections, setConnections] = useState<McpConnection[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const response = await fetch(`${API_URL}/api/admin/mcp-conexoes`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error();
      setConnections(await response.json());
    } catch {
      setError("Não foi possível carregar as conexões.");
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRevoke = async (familyId: string) => {
    if (!user) return;
    setRevokingId(familyId);
    try {
      const token = await user.getIdToken();
      const response = await fetch(`${API_URL}/api/admin/mcp-conexoes/${familyId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error();
      setConnections((prev) => prev?.filter((c) => c.familyId !== familyId) ?? null);
    } catch {
      setError("Não foi possível revogar essa conexão. Tente de novo.");
    } finally {
      setRevokingId(null);
    }
  };

  if (connections === null && !error) {
    return <AdminPageSkeleton rows={4} />;
  }

  return (
    <div className={styles.wrapper}>
      <h1 className={styles.title}>Conexões MCP</h1>
      <p className={styles.description}>
        Aplicativos de IA (Claude, ChatGPT etc.) que foram autorizados a operar o painel administrativo em
        nome de um login. Revogue aqui qualquer conexão que você não reconheça ou não use mais.
      </p>
      {error && <p className={styles.error}>{error}</p>}
      {connections && connections.length === 0 && <p className={styles.empty}>Nenhuma conexão ativa no momento.</p>}
      {connections && connections.length > 0 && (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Aplicativo</th>
              {isSuperAdmin && <th>Conta</th>}
              <th>Conectado em</th>
              <th>Último uso</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {connections.map((c) => (
              <tr key={c.familyId}>
                <td>{c.clientName}</td>
                {isSuperAdmin && <td>{c.email}</td>}
                <td>{formatData(c.createdAt)}</td>
                <td>{formatData(c.lastUsedAt)}</td>
                <td>
                  <button
                    type="button"
                    className={styles.revokeButton}
                    disabled={revokingId === c.familyId}
                    onClick={() => handleRevoke(c.familyId)}
                  >
                    {revokingId === c.familyId ? "Revogando…" : "Revogar"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
