"use client";

import { FormEvent, useEffect, useState } from "react";
import { useAdminAuth } from "../AdminAuthContext";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import { useEditingPresence } from "@/hooks/useEditingPresence";
import { useConflictAwareSave } from "@/hooks/useConflictAwareSave";
import EditingPresenceBanner from "@/components/editing-presence-banner/EditingPresenceBanner";
import ConflictModal from "@/components/conflict-modal/ConflictModal";
import styles from "./contatos.module.css";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
type Phone = { label: string; number: string; order: number; hidden: boolean };
type Contacts = { phones: Phone[]; whatsapp: string; facebookUrl: string; instagramUrl: string; updatedAt?: string; updatedBy?: string };
type NewPhone = { label: string; number: string };

export default function ContatosAdminPage() {
  const { user, isSuperAdmin } = useAdminAuth();
  const [contacts, setContacts] = useState<Contacts | null>(null);
  const [savingLinks, setSavingLinks] = useState(false);
  const [savingPhone, setSavingPhone] = useState<number | null>(null);
  const [addingPhone, setAddingPhone] = useState(false);
  const [message, setMessage] = useState("");
  const [newPhone, setNewPhone] = useState<NewPhone>({ label: "", number: "" });
  const { others } = useEditingPresence("contacts", user ? "singleton" : null);
  const { conflict, runConflictAwareRequest, dismissConflict } = useConflictAwareSave<Contacts>();

  async function authFetch(path: string, init: RequestInit = {}) {
    const token = await user!.getIdToken();
    return fetch(`${API_URL}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
    });
  }

  useEffect(() => {
    if (!user) return;
    void authFetch("/api/admin/contacts").then(async (response) => {
      if (!response.ok) throw new Error("Não foi possível carregar os contatos");
      setContacts(await response.json() as Contacts);
    }).catch((error: Error) => setMessage(error.message));
  }, [user]);

  async function saveLinks(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!contacts) return;
    setSavingLinks(true);
    setMessage("");
    const response = await runConflictAwareRequest(() =>
      authFetch("/api/admin/contacts", { method: "PUT", body: JSON.stringify({ ...contacts, expectedUpdatedAt: contacts.updatedAt }) })
    );
    setSavingLinks(false);
    if (!response) return;
    if (!response.ok) {
      setMessage("Não foi possível salvar os dados fixos");
      return;
    }
    setContacts(await response.json() as Contacts);
    setMessage("Dados fixos salvos.");
  }

  function updatePhone(index: number, patch: Partial<Phone>) {
    if (!contacts) return;
    const next = [...contacts.phones];
    next[index] = { ...next[index], ...patch };
    setContacts({ ...contacts, phones: next });
  }

  async function persistPhone(index: number) {
    if (!contacts) return;
    setSavingPhone(index);
    setMessage("");
    const response = await authFetch(`/api/admin/contacts/phones/${index}`, {
      method: "PATCH",
      body: JSON.stringify(contacts.phones[index]),
    });
    setSavingPhone(null);
    setMessage(response.ok ? "Telefone salvo." : "Não foi possível salvar o telefone");
  }

  async function addPhone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newPhone.label.trim() || !newPhone.number.trim()) {
      setMessage("Informe o rótulo e o número do telefone");
      return;
    }
    setAddingPhone(true);
    setMessage("");
    const response = await authFetch("/api/admin/contacts/phones", {
      method: "POST",
      body: JSON.stringify({ label: newPhone.label.trim(), number: newPhone.number.trim() }),
    });
    setAddingPhone(false);
    if (!response.ok) {
      setMessage("Não foi possível adicionar o telefone");
      return;
    }
    const phone = await response.json() as Phone;
    setContacts((current) => current ? { ...current, phones: [...current.phones, phone] } : current);
    setNewPhone({ label: "", number: "" });
    setMessage("Telefone adicionado.");
  }

  async function deletePhone(index: number) {
    if (!isSuperAdmin) return;
    if (!window.confirm("Excluir este telefone?")) return;
    const response = await authFetch(`/api/admin/contacts/phones/${index}`, { method: "DELETE" });
    if (!response.ok) {
      setMessage("Apenas superadmin pode excluir telefones");
      return;
    }
    setContacts((current) => current ? {
      ...current,
      phones: current.phones.filter((_phone, phoneIndex) => phoneIndex !== index).map((phone, order) => ({ ...phone, order })),
    } : current);
    setMessage("Telefone excluído.");
  }

  async function movePhone(index: number, direction: -1 | 1) {
    if (!contacts) return;
    const target = index + direction;
    if (target < 0 || target >= contacts.phones.length) return;
    const indexes = contacts.phones.map((_phone, phoneIndex) => phoneIndex);
    [indexes[index], indexes[target]] = [indexes[target], indexes[index]];
    const response = await authFetch("/api/admin/contacts/phones/reorder", {
      method: "PATCH",
      body: JSON.stringify({ orderedIndexes: indexes }),
    });
    if (!response.ok) {
      setMessage("Não foi possível reordenar os telefones");
      return;
    }
    setContacts({ ...contacts, phones: await response.json() as Phone[] });
    setMessage("Ordem dos telefones atualizada.");
  }

  if (!contacts) {
    return <AdminPageSkeleton rows={4} />;
  }

  return (
    <section className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>Configurações públicas</span>
          <h1>Contatos</h1>
          <p>Organize os dados de contato exibidos no site. Salve cada bloco somente quando terminar de editá-lo.</p>
        </div>
      </header>

      <EditingPresenceBanner others={others} />

      <form className={styles.panel} onSubmit={saveLinks}>
        <div className={styles.panelHeader}>
          <div><span className={styles.panelKicker}>Bloco 1</span><h2>Dados fixos e redes sociais</h2><p>Esses links aparecem nas áreas institucionais e no rodapé do site.</p></div>
          <span className={styles.panelIcon} aria-hidden="true">↗</span>
        </div>
        <div className={styles.fieldsGrid}>
          <label className={styles.field}><span>WhatsApp</span><small>Número ou link de atendimento</small><input value={contacts.whatsapp} onChange={(event) => setContacts({ ...contacts, whatsapp: event.target.value })} placeholder="(11) 99999-9999" /></label>
          <label className={styles.field}><span>Facebook</span><small>Endereço completo da página</small><input type="url" value={contacts.facebookUrl} onChange={(event) => setContacts({ ...contacts, facebookUrl: event.target.value })} placeholder="https://facebook.com/..." /></label>
          <label className={styles.field}><span>Instagram</span><small>Endereço completo do perfil</small><input type="url" value={contacts.instagramUrl} onChange={(event) => setContacts({ ...contacts, instagramUrl: event.target.value })} placeholder="https://instagram.com/..." /></label>
        </div>
        <div className={styles.panelFooter}><span className={styles.helper}>As alterações ficam registradas no audit log.</span><button className={styles.primaryButton} disabled={savingLinks} type="submit">{savingLinks ? "Salvando…" : "Salvar dados fixos"}</button></div>
      </form>

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div><span className={styles.panelKicker}>Bloco 2</span><h2>Telefones da paróquia</h2><p>Visualize, edite, ordene e cadastre os telefones exibidos no site.</p></div>
          <span className={styles.countBadge}>{contacts.phones.length} {contacts.phones.length === 1 ? "telefone" : "telefones"}</span>
        </div>
        <div className={styles.phoneList}>
          {contacts.phones.length === 0 && <p className={styles.emptyState}>Nenhum telefone cadastrado ainda.</p>}
          {contacts.phones.map((phone, index) => (
            <form className={styles.phoneCard} key={`${phone.number}-${index}`} onSubmit={(event) => { event.preventDefault(); void persistPhone(index); }}>
              <div className={styles.phoneNumber}>{String(index + 1).padStart(2, "0")}</div>
              <div className={styles.phoneFields}>
                <label className={styles.field}><span>Rótulo</span><input value={phone.label} onChange={(event) => updatePhone(index, { label: event.target.value })} /></label>
                <label className={styles.field}><span>Número</span><input value={phone.number} onChange={(event) => updatePhone(index, { number: event.target.value })} /></label>
                <label className={styles.checkField}><input type="checkbox" checked={!phone.hidden} onChange={(event) => updatePhone(index, { hidden: !event.target.checked })} /><span>Visível no site</span></label>
              </div>
              <div className={styles.phoneActions}><button className={styles.smallButton} type="button" onClick={() => void movePhone(index, -1)} disabled={index === 0} aria-label="Mover para cima">↑</button><button className={styles.smallButton} type="button" onClick={() => void movePhone(index, 1)} disabled={index === contacts.phones.length - 1} aria-label="Mover para baixo">↓</button><button className={styles.secondaryButton} type="submit" disabled={savingPhone === index}>{savingPhone === index ? "Salvando…" : "Salvar"}</button>{isSuperAdmin && <button className={styles.dangerButton} type="button" onClick={() => void deletePhone(index)}>Excluir</button>}</div>
            </form>
          ))}
        </div>
        <form className={styles.addPhone} onSubmit={addPhone}>
          <div className={styles.addPhoneHeader}><div><h3>Adicionar novo telefone</h3><p>Crie um rótulo claro para facilitar a identificação.</p></div><span className={styles.plus} aria-hidden="true">+</span></div>
          <div className={styles.addPhoneFields}><label className={styles.field}><span>Rótulo</span><input value={newPhone.label} onChange={(event) => setNewPhone({ ...newPhone, label: event.target.value })} placeholder="Secretaria" /></label><label className={styles.field}><span>Número</span><input value={newPhone.number} onChange={(event) => setNewPhone({ ...newPhone, number: event.target.value })} placeholder="(11) 0000-0000" /></label><button className={styles.primaryButton} disabled={addingPhone} type="submit">{addingPhone ? "Adicionando…" : "Adicionar telefone"}</button></div>
        </form>
      </section>
      {message && <p className={styles.status} role="status">{message}</p>}
      {conflict && (
        <ConflictModal
          updatedBy={conflict.latest.updatedBy}
          updatedAt={conflict.latest.updatedAt}
          onReload={async () => {
            dismissConflict();
            const response = await authFetch("/api/admin/contacts");
            if (response.ok) setContacts(await response.json() as Contacts);
          }}
          onCancel={dismissConflict}
        />
      )}
    </section>
  );
}
