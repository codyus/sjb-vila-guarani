"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../AdminAuthContext";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import { useEditingPresence } from "@/hooks/useEditingPresence";
import { useConflictAwareSave } from "@/hooks/useConflictAwareSave";
import EditingPresenceBanner from "@/components/editing-presence-banner/EditingPresenceBanner";
import ConflictModal from "@/components/conflict-modal/ConflictModal";
import styles from "./sacramentos.module.css";

interface AdminSacramento {
  id: string;
  nome: string;
  slug: string;
  descricao: string;
  requisitos: string[];
  order: number;
  hidden: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";
const EMPTY_DRAFT = { nome: "", slug: "", descricao: "", requisitosText: "" };

function requisitosToText(requisitos: string[]): string {
  return requisitos.join("\n");
}

function textToRequisitos(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export default function AdminSacramentosPage() {
  const { user, loading, isAdmin, isSuperAdmin } = useAdminAuth();
  const router = useRouter();

  const [sacramentos, setSacramentos] = useState<AdminSacramento[]>([]);
  const [fetching, setFetching] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackIsError, setFeedbackIsError] = useState(false);
  const { others } = useEditingPresence("sacramento", creating ? null : selectedId);
  const { conflict, runConflictAwareRequest, dismissConflict } = useConflictAwareSave<AdminSacramento>();

  useEffect(() => {
    if (!loading && (!user || isAdmin === false)) {
      router.replace("/admin/login");
    }
  }, [loading, user, isAdmin, router]);

  async function load() {
    if (!user) return;
    setFetching(true);
    const token = await user.getIdToken();
    const res = await fetch(`${API_URL}/api/admin/sacramentos`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await res.json()) as AdminSacramento[];
    setSacramentos(data.sort((a, b) => a.order - b.order));
    setFetching(false);
  }

  useEffect(() => {
    if (!user || isAdmin !== true) return;
    load();
  }, [user, isAdmin]);

  const selectedSacramento = useMemo(
    () => sacramentos.find((s) => s.id === selectedId) ?? null,
    [sacramentos, selectedId]
  );

  function openEditor(sacramento: AdminSacramento) {
    setSelectedId(sacramento.id);
    setCreating(false);
    setDraft({
      nome: sacramento.nome,
      slug: sacramento.slug,
      descricao: sacramento.descricao,
      requisitosText: requisitosToText(sacramento.requisitos),
    });
    setFeedback(null);
  }

  function openCreate() {
    setSelectedId(null);
    setCreating(true);
    setDraft(EMPTY_DRAFT);
    setFeedback(null);
  }

  function showFeedback(message: string, isError: boolean) {
    setFeedback(message);
    setFeedbackIsError(isError);
  }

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

  async function save() {
    if (!user) return;
    if (!draft.nome.trim() || !draft.slug.trim() || !draft.descricao.trim()) {
      showFeedback("Nome, slug e descrição são obrigatórios.", true);
      return;
    }
    setSaving(true);
    try {
      const requisitos = textToRequisitos(draft.requisitosText);
      if (creating) {
        const res = await authFetch("/api/admin/sacramentos", {
          method: "POST",
          body: JSON.stringify({
            nome: draft.nome,
            slug: draft.slug,
            descricao: draft.descricao,
            requisitos,
          }),
        });
        if (!res.ok) throw new Error();
        const created = (await res.json()) as AdminSacramento;
        await load();
        setSelectedId(created.id);
        setCreating(false);
        showFeedback("Sacramento criado.", false);
      } else if (selectedSacramento) {
        const res = await runConflictAwareRequest(() =>
          authFetch(`/api/admin/sacramentos/${selectedSacramento.id}`, {
            method: "PATCH",
            body: JSON.stringify({
              nome: draft.nome,
              slug: draft.slug,
              descricao: draft.descricao,
              requisitos,
              expectedUpdatedAt: selectedSacramento.updatedAt,
            }),
          })
        );
        if (!res) return;
        if (!res.ok) throw new Error();
        await load();
        showFeedback("Salvo.", false);
      }
    } catch {
      showFeedback("Erro ao salvar. Tente novamente.", true);
    } finally {
      setSaving(false);
    }
  }

  async function toggleHidden(sacramento: AdminSacramento) {
    if (!user) return;
    try {
      const res = await authFetch(`/api/admin/sacramentos/${sacramento.id}`, {
        method: "PATCH",
        body: JSON.stringify({ hidden: !sacramento.hidden }),
      });
      if (!res.ok) throw new Error();
      await load();
    } catch {
      showFeedback("Erro ao alterar visibilidade.", true);
    }
  }

  async function move(sacramento: AdminSacramento, direction: -1 | 1) {
    if (!user) return;
    const sorted = [...sacramentos].sort((a, b) => a.order - b.order);
    const index = sorted.findIndex((s) => s.id === sacramento.id);
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sorted.length) return;
    const reordered = [...sorted];
    [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];
    try {
      const res = await authFetch("/api/admin/sacramentos/reorder/all", {
        method: "PATCH",
        body: JSON.stringify({ orderedIds: reordered.map((s) => s.id) }),
      });
      if (!res.ok) throw new Error();
      await load();
    } catch {
      showFeedback("Erro ao reordenar.", true);
    }
  }

  async function remove() {
    if (!user || !selectedSacramento) return;
    if (!window.confirm(`Excluir o sacramento "${selectedSacramento.nome}"? Esta ação não pode ser desfeita.`)) {
      return;
    }
    try {
      const res = await authFetch(`/api/admin/sacramentos/${selectedSacramento.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error();
      setSelectedId(null);
      await load();
      showFeedback("Sacramento excluído.", false);
    } catch {
      showFeedback("Erro ao excluir.", true);
    }
  }

  if (loading || !user || isAdmin !== true) {
    return <AdminPageSkeleton />;
  }

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <span className={styles.eyebrow}>Conteúdo público</span>
        <h1>Sacramentos</h1>
        <p>
          Gerencie nome, slug, descrição e requisitos de cada sacramento exibido
          na página pública. Ocultar/mostrar e reordenar exigem papel de
          administrador; excluir exige superadministrador. Enquanto a coleção
          estiver vazia, os cinco textos atuais (Batismo, Primeira Eucaristia,
          Crisma, Matrimônio e Confissão) são importados automaticamente na
          primeira vez que esta tela é aberta.
        </p>
      </div>

      <div className={styles.topBar}>
        <button type="button" className={styles.primaryButton} onClick={openCreate}>
          + Novo sacramento
        </button>
      </div>

      {fetching ? (
        <AdminPageSkeleton showHeading={false} rows={3} />
      ) : (
        <div className={styles.layout}>
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2>Sacramentos cadastrados</h2>
              <span className={styles.countBadge}>{sacramentos.length}</span>
            </div>

            {sacramentos.length === 0 ? (
              <p className={styles.emptyState}>Nenhum sacramento cadastrado ainda.</p>
            ) : (
              <ul className={styles.list}>
                {sacramentos.map((sacramento, index) => (
                  <li key={sacramento.id}>
                    <div
                      className={`${styles.listItem} ${selectedId === sacramento.id ? styles.listItemActive : ""} ${sacramento.hidden ? styles.listItemHidden : ""}`}
                    >
                      <button
                        type="button"
                        className={styles.listItemInfo}
                        onClick={() => openEditor(sacramento)}
                      >
                        <span className={styles.listItemTitle}>{sacramento.nome}</span>
                        <span className={styles.listItemMeta}>
                          {sacramento.hidden ? "Oculto" : "Visível"} · ordem {sacramento.order}
                        </span>
                      </button>
                      <div className={styles.reorderButtons}>
                        <button
                          type="button"
                          className={styles.reorderButton}
                          onClick={() => move(sacramento, -1)}
                          disabled={index === 0}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className={styles.reorderButton}
                          onClick={() => move(sacramento, 1)}
                          disabled={index === sacramentos.length - 1}
                        >
                          ↓
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className={styles.panel}>
            {creating || selectedSacramento ? (
              <>
                <h2 className={styles.editorTitle}>
                  {creating ? "Novo sacramento" : selectedSacramento?.nome}
                </h2>

                <EditingPresenceBanner others={others} />

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="sacramento-nome">
                    Nome
                  </label>
                  <input
                    id="sacramento-nome"
                    className={styles.input}
                    value={draft.nome}
                    onChange={(event) => setDraft((d) => ({ ...d, nome: event.target.value }))}
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="sacramento-slug">
                    Slug
                  </label>
                  <input
                    id="sacramento-slug"
                    className={styles.input}
                    value={draft.slug}
                    onChange={(event) => setDraft((d) => ({ ...d, slug: event.target.value }))}
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="sacramento-descricao">
                    Descrição
                  </label>
                  <textarea
                    id="sacramento-descricao"
                    className={styles.textarea}
                    value={draft.descricao}
                    onChange={(event) => setDraft((d) => ({ ...d, descricao: event.target.value }))}
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="sacramento-requisitos">
                    Requisitos (um por linha)
                  </label>
                  <textarea
                    id="sacramento-requisitos"
                    className={styles.textarea}
                    value={draft.requisitosText}
                    onChange={(event) =>
                      setDraft((d) => ({ ...d, requisitosText: event.target.value }))
                    }
                  />
                </div>

                <div className={styles.actions}>
                  <button type="button" className={styles.primaryButton} onClick={save} disabled={saving}>
                    {saving ? "Salvando…" : "Salvar"}
                  </button>
                  {selectedSacramento && (
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      onClick={() => toggleHidden(selectedSacramento)}
                    >
                      {selectedSacramento.hidden ? "Mostrar" : "Ocultar"}
                    </button>
                  )}
                  {selectedSacramento && isSuperAdmin === true && (
                    <button type="button" className={styles.dangerButton} onClick={remove}>
                      Excluir
                    </button>
                  )}
                </div>

                {feedback && (
                  <p className={feedbackIsError ? styles.feedbackError : styles.feedback}>{feedback}</p>
                )}
              </>
            ) : (
              <p className={styles.editorEmpty}>Selecione um sacramento na lista para editar, ou crie um novo.</p>
            )}
          </div>
        </div>
      )}

      {conflict && (
        <ConflictModal
          updatedBy={conflict.latest.updatedBy}
          updatedAt={conflict.latest.updatedAt}
          onReload={async () => {
            dismissConflict();
            await load();
          }}
          onCancel={dismissConflict}
        />
      )}
    </div>
  );
}
