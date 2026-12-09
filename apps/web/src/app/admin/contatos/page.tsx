"use client";

import { useEffect, useState } from "react";
import { useAdminAuth } from "../AdminAuthContext";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
type Phone = { label: string; number: string; order: number; hidden: boolean };
type Contacts = { phones: Phone[]; whatsapp: string; facebookUrl: string; instagramUrl: string };

export default function ContatosAdminPage() {
  const { user } = useAdminAuth();
  const [contacts, setContacts] = useState<Contacts | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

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

  async function save(values: Contacts) {
    setSaving(true);
    setMessage("");
    const response = await authFetch("/api/admin/contacts", { method: "PUT", body: JSON.stringify(values) });
    setSaving(false);
    if (!response.ok) { setMessage("Não foi possível salvar os links"); return; }
    setContacts(await response.json() as Contacts);
    setMessage("Salvo.");
  }

  async function updatePhone(index: number, patch: Partial<Phone>) {
    if (!contacts) return;
    const next = [...contacts.phones];
    next[index] = { ...next[index], ...patch };
    setContacts({ ...contacts, phones: next });
  }

  async function persistPhone(index: number) {
    if (!contacts) return;
    const response = await authFetch(`/api/admin/contacts/phones/${index}`, { method: "PATCH", body: JSON.stringify(contacts.phones[index]) });
    if (!response.ok) { setMessage("Não foi possível salvar o telefone"); return; }
    setMessage("Telefone salvo.");
  }

  async function addPhone() {
    const label = window.prompt("Rótulo do telefone", "Telefone");
    const number = window.prompt("Número do telefone");
    if (!label || !number) return;
    const response = await authFetch("/api/admin/contacts/phones", { method: "POST", body: JSON.stringify({ label, number }) });
    if (!response.ok) { setMessage("Informe um número para adicionar"); return; }
    const phone = await response.json() as Phone;
    setContacts((current) => current ? { ...current, phones: [...current.phones, phone] } : current);
  }

  async function deletePhone(index: number) {
    if (!window.confirm("Excluir este telefone? Essa ação exige superadmin.")) return;
    const response = await authFetch(`/api/admin/contacts/phones/${index}`, { method: "DELETE" });
    if (!response.ok) { setMessage("Apenas superadmin pode excluir telefones"); return; }
    setContacts((current) => current ? { ...current, phones: current.phones.filter((_phone, phoneIndex) => phoneIndex !== index).map((phone, order) => ({ ...phone, order })) } : current);
  }

  async function movePhone(index: number, direction: -1 | 1) {
    if (!contacts) return;
    const target = index + direction;
    if (target < 0 || target >= contacts.phones.length) return;
    const indexes = contacts.phones.map((_phone, phoneIndex) => phoneIndex);
    [indexes[index], indexes[target]] = [indexes[target], indexes[index]];
    const response = await authFetch("/api/admin/contacts/phones/reorder", { method: "PATCH", body: JSON.stringify({ orderedIndexes: indexes }) });
    if (!response.ok) { setMessage("Não foi possível reordenar"); return; }
    setContacts({ ...contacts, phones: await response.json() as Phone[] });
  }

  if (!contacts) return <section><h1>Contatos</h1><p>{message || "Carregando…"}</p></section>;
  return (
    <section>
      <h1>Contatos</h1>
      <p>Os contatos públicos são lidos do Firestore. Alterações ficam registradas no audit log.</p>
      <form onSubmit={(event) => { event.preventDefault(); void save(contacts); }}>
        <label>WhatsApp<input value={contacts.whatsapp} onChange={(event) => setContacts({ ...contacts, whatsapp: event.target.value })} /></label>
        <label>Facebook<input type="url" value={contacts.facebookUrl} onChange={(event) => setContacts({ ...contacts, facebookUrl: event.target.value })} /></label>
        <label>Instagram<input type="url" value={contacts.instagramUrl} onChange={(event) => setContacts({ ...contacts, instagramUrl: event.target.value })} /></label>
        <button disabled={saving} type="submit">{saving ? "Salvando…" : "Salvar links"}</button>
      </form>
      <h2>Telefones</h2>
      {contacts.phones.map((phone, index) => <fieldset key={`${phone.number}-${index}`}>
        <legend>Telefone {index + 1}</legend>
        <label>Rótulo<input value={phone.label} onChange={(event) => void updatePhone(index, { label: event.target.value })} onBlur={() => void persistPhone(index)} /></label>
        <label>Número<input value={phone.number} onChange={(event) => void updatePhone(index, { number: event.target.value })} onBlur={() => void persistPhone(index)} /></label>
        <label><input type="checkbox" checked={!phone.hidden} onChange={(event) => { void updatePhone(index, { hidden: !event.target.checked }); void persistPhone(index); }} /> Visível no site</label>
        <button type="button" onClick={() => void movePhone(index, -1)} disabled={index === 0}>↑</button>
        <button type="button" onClick={() => void movePhone(index, 1)} disabled={index === contacts.phones.length - 1}>↓</button>
        <button type="button" onClick={() => void deletePhone(index)}>Excluir</button>
      </fieldset>)}
      <button type="button" onClick={() => void addPhone()}>Adicionar telefone</button>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
