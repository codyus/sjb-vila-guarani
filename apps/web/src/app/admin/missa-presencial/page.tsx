"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../AdminAuthContext";
import RichTextEditor from "../noticias/RichTextEditor";
import type { MissaPresencialGroup } from "@/lib/types";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import { useEditingPresence } from "@/hooks/useEditingPresence";
import { useConflictAwareSave } from "@/hooks/useConflictAwareSave";
import EditingPresenceBanner from "@/components/editing-presence-banner/EditingPresenceBanner";
import ConflictModal from "@/components/conflict-modal/ConflictModal";
import styles from "./missa-presencial.module.css";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

type Draft = { title: string; introHtml: string; groups: MissaPresencialGroup[]; updatedAt?: string; updatedBy?: string };

function newGroup(order: number): MissaPresencialGroup {
  return { id: `grupo-${Date.now()}`, title: "Novo grupo", subtitle: "", contentHtml: "<p></p>", order, hidden: false };
}

export default function AdminMissaPresencialPage() {
  const { user, loading, isAdmin } = useAdminAuth();
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [token, setToken] = useState("");
  const [fetching, setFetching] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const { others } = useEditingPresence("missa-presencial", user && isAdmin === true ? "singleton" : null);
  const { conflict, runConflictAwareRequest, dismissConflict } = useConflictAwareSave<Draft>();

  useEffect(() => {
    if (!loading && (!user || isAdmin === false)) router.replace("/admin/login");
  }, [loading, user, isAdmin, router]);

  useEffect(() => {
    if (!user || isAdmin !== true) return;
    (async () => {
      const authToken = await user.getIdToken();
      setToken(authToken);
      const response = await fetch(`${API_URL}/api/admin/missa-presencial`, { headers: { Authorization: `Bearer ${authToken}` } });
      if (!response.ok) { setFeedback("Não foi possível carregar o conteúdo."); setFetching(false); return; }
      const data = await response.json() as Draft;
      setDraft({ ...data, groups: [...data.groups].sort((a, b) => a.order - b.order) });
      setFetching(false);
    })();
  }, [user, isAdmin]);

  function updateGroup(id: string, patch: Partial<MissaPresencialGroup>) {
    setDraft((current) => current ? { ...current, groups: current.groups.map((group) => group.id === id ? { ...group, ...patch } : group) } : current);
  }

  function moveGroup(index: number, direction: -1 | 1) {
    setDraft((current) => {
      if (!current) return current;
      const target = index + direction;
      if (target < 0 || target >= current.groups.length) return current;
      const groups = [...current.groups];
      [groups[index], groups[target]] = [groups[target], groups[index]];
      return { ...current, groups: groups.map((group, order) => ({ ...group, order })) };
    });
  }

  async function save() {
    if (!draft) return;
    setSaving(true); setFeedback(null);
    const res = await runConflictAwareRequest(() =>
      fetch(`${API_URL}/api/admin/missa-presencial`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...draft, expectedUpdatedAt: draft.updatedAt }),
      })
    );
    if (!res) { setSaving(false); return; }
    if (res.ok) {
      const saved = await res.json() as Draft;
      setDraft({ ...saved, groups: [...saved.groups].sort((a, b) => a.order - b.order) });
      setFeedback("Conteúdo salvo.");
    } else setFeedback("Erro ao salvar. Verifique os campos e tente novamente.");
    setSaving(false);
  }

  if (loading || !user || isAdmin !== true || fetching || !draft) return <AdminPageSkeleton />;

  return (
    <div className={styles.wrapper}>
      <h1>Valores de missa presencial</h1>
      <p className={styles.hint}>Edite a frase introdutória e organize grupos com título, subtítulo e texto formatado.</p>
      <EditingPresenceBanner others={others} />
      <section className={styles.panel}>
        <label>Título da página<input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
        <div className={styles.field}><span className={styles.label}>Frase introdutória</span><RichTextEditor value={draft.introHtml} token={token} onChange={(introHtml) => setDraft({ ...draft, introHtml })} /></div>
      </section>
      <div className={styles.groupsHeader}><h2>Grupos</h2><button type="button" onClick={() => setDraft({ ...draft, groups: [...draft.groups, newGroup(draft.groups.length)] })}>Adicionar grupo</button></div>
      <div className={styles.groups}>
        {draft.groups.map((group, index) => (
          <section className={styles.panel} key={group.id}>
            <div className={styles.groupHeader}><h3>Grupo {index + 1}</h3><div className={styles.actions}><button type="button" onClick={() => moveGroup(index, -1)} disabled={index === 0}>↑</button><button type="button" onClick={() => moveGroup(index, 1)} disabled={index === draft.groups.length - 1}>↓</button><button type="button" onClick={() => updateGroup(group.id, { hidden: !group.hidden })}>{group.hidden ? "Publicar" : "Ocultar"}</button><button type="button" className={styles.danger} onClick={() => setDraft({ ...draft, groups: draft.groups.filter((item) => item.id !== group.id).map((item, order) => ({ ...item, order })) })}>Excluir</button></div></div>
            <label>Título<input value={group.title} onChange={(event) => updateGroup(group.id, { title: event.target.value })} /></label>
            <label>Subtítulo<input value={group.subtitle} onChange={(event) => updateGroup(group.id, { subtitle: event.target.value })} /></label>
            <div className={styles.field}><span className={styles.label}>Texto do grupo</span><RichTextEditor value={group.contentHtml} token={token} onChange={(contentHtml) => updateGroup(group.id, { contentHtml })} /></div>
            {group.hidden ? <p className={styles.hidden}>Este grupo está oculto na página pública.</p> : null}
          </section>
        ))}
      </div>
      <div className={styles.saveBar}><button type="button" className={styles.save} onClick={save} disabled={saving}>{saving ? "Salvando…" : "Salvar alterações"}</button>{feedback ? <span role="status">{feedback}</span> : null}</div>
      {conflict && (
        <ConflictModal
          updatedBy={conflict.latest.updatedBy}
          updatedAt={conflict.latest.updatedAt}
          onReload={async () => {
            dismissConflict();
            const authToken = await user!.getIdToken();
            const response = await fetch(`${API_URL}/api/admin/missa-presencial`, { headers: { Authorization: `Bearer ${authToken}` } });
            if (response.ok) {
              const data = await response.json() as Draft;
              setDraft({ ...data, groups: [...data.groups].sort((a, b) => a.order - b.order) });
            }
          }}
          onCancel={dismissConflict}
        />
      )}
    </div>
  );
}
