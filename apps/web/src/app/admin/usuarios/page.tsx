"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAdminAuth } from "../AdminAuthContext";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import styles from "./usuarios.module.css";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

type AdminRole = "admin" | "superadmin";

interface AdminUser {
  id: string;
  email: string;
  role: AdminRole;
  createdAt?: string;
  updatedAt?: string;
  lastAccessAt?: string;
}

const ROLE_LABELS: Record<AdminRole, string> = {
  admin: "Administrador",
  superadmin: "Superadministrador",
};

interface BulkCreateResult {
  email: string;
  status: "created" | "granted_existing_account" | "already_exists" | "error";
  message?: string;
}

const BULK_STATUS_LABELS: Record<BulkCreateResult["status"], string> = {
  created: "Criado — e-mail de definição de senha enviado",
  granted_existing_account: "Conta já existia — acesso concedido",
  already_exists: "Já tinha acesso administrativo",
  error: "Erro",
};

function formatDate(value?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(date);
}

export default function AdminUsuariosPage() {
  const { user, loading, isAdmin, isSuperAdmin } = useAdminAuth();
  const router = useRouter();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackIsError, setFeedbackIsError] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "grant">("create");
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState<AdminRole>("admin");
  const [creating, setCreating] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [bulkRows, setBulkRows] = useState<Array<{ email: string; name: string }>>([{ email: "", name: "" }]);
  const [bulkResults, setBulkResults] = useState<BulkCreateResult[] | null>(null);

  const [savingId, setSavingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && (!user || isAdmin === false)) router.replace("/admin/login");
  }, [loading, user, isAdmin, router]);

  async function authFetch(path: string, init: RequestInit = {}) {
    const token = await user!.getIdToken();
    return fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(init.headers ?? {}),
      },
    });
  }

  async function load() {
    if (!user) return;
    setFetching(true);
    setError(null);
    try {
      const res = await authFetch("/api/admin/users");
      if (!res.ok) throw new Error();
      const data = (await res.json()) as AdminUser[];
      setUsers(data);
    } catch {
      setError("Não foi possível carregar os usuários administrativos agora.");
    } finally {
      setFetching(false);
    }
  }

  useEffect(() => {
    if (!user || isSuperAdmin !== true) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isSuperAdmin]);

  function showFeedback(message: string, isErr: boolean) {
    setFeedback(message);
    setFeedbackIsError(isErr);
    window.setTimeout(() => setFeedback(null), 4000);
  }

  function openModal() {
    setNewEmail("");
    setNewRole("admin");
    setModalError(null);
    setModalMode("create");
    setBulkRows([{ email: "", name: "" }]);
    setBulkResults(null);
    setShowModal(true);
  }

  function updateBulkRow(index: number, field: "email" | "name", value: string) {
    setBulkRows((rows) => rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  }

  function addBulkRow() {
    setBulkRows((rows) => [...rows, { email: "", name: "" }]);
  }

  function removeBulkRow(index: number) {
    setBulkRows((rows) => (rows.length <= 1 ? rows : rows.filter((_, i) => i !== index)));
  }

  async function submitBulkCreate() {
    const entries = bulkRows
      .map((row) => ({ email: row.email.trim().toLowerCase(), name: row.name.trim() || undefined }))
      .filter((row) => row.email);

    if (entries.length === 0) {
      setModalError("Informe pelo menos um e-mail.");
      return;
    }
    const invalid = entries.find((row) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email));
    if (invalid) {
      setModalError(`E-mail inválido: ${invalid.email}`);
      return;
    }

    setCreating(true);
    setModalError(null);
    setBulkResults(null);
    try {
      const res = await authFetch("/api/admin/users/bulk-create", {
        method: "POST",
        body: JSON.stringify({ role: newRole, users: entries }),
      });
      const body = (await res.json().catch(() => ({}))) as { results?: BulkCreateResult[]; error?: string };
      if (!res.ok && !body.results) {
        throw new Error(body.error ?? "Erro ao criar usuários.");
      }
      setBulkResults(body.results ?? []);
      await load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao criar usuários.");
    } finally {
      setCreating(false);
    }
  }

  async function submitCreate() {
    const email = newEmail.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setModalError("Informe um e-mail válido.");
      return;
    }
    setCreating(true);
    setModalError(null);
    try {
      const res = await authFetch("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({ email, role: newRole }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Erro ao adicionar usuário.");
      }
      setShowModal(false);
      await load();
      showFeedback(`Acesso administrativo concedido a ${email}.`, false);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : "Erro ao adicionar usuário.");
    } finally {
      setCreating(false);
    }
  }

  async function changeRole(target: AdminUser, role: AdminRole) {
    if (role === target.role) return;
    setSavingId(target.id);
    try {
      const res = await authFetch(`/api/admin/users/${encodeURIComponent(target.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Erro ao alterar papel.");
      }
      await load();
      showFeedback(`Papel de ${target.email} atualizado.`, false);
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : "Erro ao alterar papel.", true);
    } finally {
      setSavingId(null);
    }
  }

  async function removeAccess(target: AdminUser) {
    if (!window.confirm(`Remover o acesso administrativo de "${target.email}"? A conta de login não é excluída, só a permissão.`)) {
      return;
    }
    setRemovingId(target.id);
    try {
      const res = await authFetch(`/api/admin/users/${encodeURIComponent(target.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Erro ao remover acesso.");
      }
      await load();
      showFeedback(`Acesso administrativo de ${target.email} removido.`, false);
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : "Erro ao remover acesso.", true);
    } finally {
      setRemovingId(null);
    }
  }

  if (loading || !user || isSuperAdmin === null) return <AdminPageSkeleton />;

  if (!isSuperAdmin) {
    return (
      <div className={styles.page} role="alert">
        <p className={styles.eyebrow}>Permissão necessária</p>
        <h1>Acesso negado</h1>
        <p>A tela de usuários administrativos está disponível somente para superadministradores.</p>
        <Link className={styles.permissionLink} href="/admin">Voltar ao início do admin</Link>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <span className={styles.eyebrow}>Operação</span>
        <h1>Usuários administrativos</h1>
        <p>
          Conceda, altere ou revogue acesso ao painel administrativo. Conceder acesso aqui
          não cria uma conta de login — a pessoa precisa ter (ou criar) uma conta com esse
          e-mail para conseguir entrar. Revogar acesso não exclui a conta, só a permissão.
        </p>
      </div>

      <div className={styles.topBar}>
        <button type="button" className={styles.primaryButton} onClick={openModal}>
          + Adicionar usuário
        </button>
      </div>

      {feedback && (
        <p className={feedbackIsError ? styles.feedbackError : styles.feedback}>{feedback}</p>
      )}

      {fetching ? (
        <AdminPageSkeleton showHeading={false} rows={4} />
      ) : (
        <div className={styles.panel}>
          <div className={styles.panelHeader}>
            <h2>Usuários com acesso</h2>
            <span className={styles.countBadge}>{users.length}</span>
          </div>

          {error && <p className={styles.error}>{error}</p>}

          {!error && users.length === 0 && (
            <p className={styles.emptyState}>Nenhum usuário administrativo cadastrado ainda.</p>
          )}

          {!error && users.length > 0 && (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>E-mail</th>
                  <th>Papel</th>
                  <th>Criado em</th>
                  <th>Último acesso</th>
                  <th aria-hidden />
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className={styles.userEmailCell}>{u.email}</td>
                    <td>
                      <select
                        aria-label={`Papel de ${u.email}`}
                        className={styles.roleSelect}
                        value={u.role}
                        disabled={savingId === u.id}
                        onChange={(event) => changeRole(u, event.target.value as AdminRole)}
                      >
                        <option value="admin">{ROLE_LABELS.admin}</option>
                        <option value="superadmin">{ROLE_LABELS.superadmin}</option>
                      </select>
                    </td>
                    <td className={styles.meta}>{formatDate(u.createdAt)}</td>
                    <td className={styles.meta}>{formatDate(u.lastAccessAt)}</td>
                    <td>
                      <div className={styles.rowActions}>
                        <button
                          type="button"
                          className={styles.dangerButton}
                          onClick={() => removeAccess(u)}
                          disabled={removingId === u.id}
                        >
                          {removingId === u.id ? <span className={styles.spinnerDark} /> : "Remover acesso"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {showModal && (
        <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="add-admin-user-title">
          <div className={styles.modal}>
            <h2 id="add-admin-user-title" className={styles.modalTitle}>Adicionar usuário administrativo</h2>

            <div className={styles.modalTabs} role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={modalMode === "create"}
                className={modalMode === "create" ? styles.modalTabActive : styles.modalTab}
                onClick={() => { setModalMode("create"); setModalError(null); setBulkResults(null); }}
                disabled={creating}
              >
                Criar conta nova
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={modalMode === "grant"}
                className={modalMode === "grant" ? styles.modalTabActive : styles.modalTab}
                onClick={() => { setModalMode("grant"); setModalError(null); setBulkResults(null); }}
                disabled={creating}
              >
                Conceder acesso a conta já existente
              </button>
            </div>

            {modalMode === "create" ? (
              <>
                <p className={styles.modalSubtitle}>
                  Cria uma conta nova no Firebase pra cada e-mail (com uma senha aleatória que
                  ninguém usa) e envia por e-mail um link pra pessoa definir a própria senha —
                  ela só consegue entrar depois de fazer isso, então já cumpre a troca obrigatória
                  no primeiro acesso. O nome é opcional.
                </p>

                {bulkResults ? (
                  <div className={styles.bulkResults}>
                    {bulkResults.map((r) => (
                      <div
                        key={r.email}
                        className={r.status === "error" ? styles.bulkResultError : styles.bulkResultOk}
                      >
                        <strong>{r.email}</strong> — {BULK_STATUS_LABELS[r.status]}
                        {r.message && <div className={styles.bulkResultMessage}>{r.message}</div>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <>
                    <div className={styles.bulkRows}>
                      {bulkRows.map((row, index) => (
                        <div className={styles.bulkRow} key={index}>
                          <input
                            type="email"
                            className={styles.input}
                            placeholder="pessoa@exemplo.com"
                            value={row.email}
                            disabled={creating}
                            onChange={(event) => updateBulkRow(index, "email", event.target.value)}
                          />
                          <input
                            type="text"
                            className={styles.input}
                            placeholder="Nome (opcional)"
                            value={row.name}
                            disabled={creating}
                            onChange={(event) => updateBulkRow(index, "name", event.target.value)}
                          />
                          <button
                            type="button"
                            className={styles.removeRowButton}
                            onClick={() => removeBulkRow(index)}
                            disabled={creating || bulkRows.length <= 1}
                            aria-label="Remover linha"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                    <button type="button" className={styles.secondaryButton} onClick={addBulkRow} disabled={creating}>
                      + Adicionar outro
                    </button>

                    <div className={styles.field}>
                      <label className={styles.label} htmlFor="bulk-admin-role">Papel</label>
                      <select
                        id="bulk-admin-role"
                        className={styles.select}
                        value={newRole}
                        disabled={creating}
                        onChange={(event) => setNewRole(event.target.value as AdminRole)}
                      >
                        <option value="admin">{ROLE_LABELS.admin}</option>
                        <option value="superadmin">{ROLE_LABELS.superadmin}</option>
                      </select>
                    </div>
                  </>
                )}

                {modalError && <p className={styles.feedbackError}>{modalError}</p>}

                <div className={styles.modalActions}>
                  <button type="button" className={styles.secondaryButton} onClick={() => setShowModal(false)} disabled={creating}>
                    {bulkResults ? "Fechar" : "Cancelar"}
                  </button>
                  {!bulkResults && (
                    <button type="button" className={styles.primaryButton} onClick={submitBulkCreate} disabled={creating}>
                      {creating ? <span className={styles.spinner} /> : null}
                      {creating ? "Criando…" : "Criar"}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <p className={styles.modalSubtitle}>
                  Para quem já tem (ou vai criar) uma conta com login Google nesse e-mail —
                  só concede o papel, não cria senha nem envia e-mail nenhum.
                </p>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="new-admin-email">E-mail</label>
                  <input
                    id="new-admin-email"
                    type="email"
                    className={styles.input}
                    value={newEmail}
                    disabled={creating}
                    onChange={(event) => setNewEmail(event.target.value)}
                    placeholder="pessoa@exemplo.com"
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="new-admin-role">Papel</label>
                  <select
                    id="new-admin-role"
                    className={styles.select}
                    value={newRole}
                    disabled={creating}
                    onChange={(event) => setNewRole(event.target.value as AdminRole)}
                  >
                    <option value="admin">{ROLE_LABELS.admin}</option>
                    <option value="superadmin">{ROLE_LABELS.superadmin}</option>
                  </select>
                </div>

                {modalError && <p className={styles.feedbackError}>{modalError}</p>}

                <div className={styles.modalActions}>
                  <button type="button" className={styles.secondaryButton} onClick={() => setShowModal(false)} disabled={creating}>
                    Cancelar
                  </button>
                  <button type="button" className={styles.primaryButton} onClick={submitCreate} disabled={creating}>
                    {creating ? <span className={styles.spinner} /> : null}
                    {creating ? "Adicionando…" : "Adicionar"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
