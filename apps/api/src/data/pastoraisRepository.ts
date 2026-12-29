/**
 * Camada de acesso à coleção Firestore `pastorais`, gerenciável pelo
 * admin (ver issue #42). Diferente de data/repository.ts (que só lê o
 * data/extracted.json, somente leitura), este arquivo lê E escreve no
 * Firestore. Enquanto a coleção estiver vazia, a rota pública
 * (routes/pastorais.ts) cai de volta para o extracted.json.
 */
import { firestore } from "../firebaseAdmin";
import { getPastorais } from "./repository";
import { nowIso } from "../services/optimisticConcurrency";

const COLLECTION = "pastorais";

export interface PastoralDoc {
  id: string;
  title: string;
  subtitle?: string;
  summary: string;
  order: number;
  hidden: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

type PastoralInput = {
  title: string;
  subtitle?: string;
  summary: string;
  order: number;
  hidden: boolean;
  updatedAt?: string;
  updatedBy?: string;
};

function fromSnapshot(doc: FirebaseFirestore.QueryDocumentSnapshot | FirebaseFirestore.DocumentSnapshot): PastoralDoc | null {
  const data = doc.data();
  if (!data) return null;
  return {
    id: doc.id,
    title: String(data.title ?? ""),
    subtitle: typeof data.subtitle === "string" && data.subtitle.length > 0 ? data.subtitle : undefined,
    summary: String(data.summary ?? ""),
    order: typeof data.order === "number" ? data.order : 0,
    hidden: Boolean(data.hidden),
    updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : undefined,
    updatedBy: typeof data.updatedBy === "string" ? data.updatedBy : undefined,
  };
}

/**
 * Importa os dados legados quando a coleção administrável ainda está vazia.
 * Isso mantém o conteúdo público existente editável no painel, sem exigir
 * cadastro manual das pastorais já extraídas do site antigo.
 */
export async function seedPastoraisFromExtracted(): Promise<PastoralDoc[]> {
  const existing = await firestore.collection(COLLECTION).get();
  if (!existing.empty) {
    return listAllPastorais();
  }

  const legacy = getPastorais();
  if (legacy.length === 0) return [];

  const batch = firestore.batch();
  legacy.forEach((pastoral, index) => {
    const ref = firestore.collection(COLLECTION).doc(pastoral.id);
    batch.set(ref, {
      title: pastoral.title,
      summary: pastoral.description,
      order: index,
      hidden: false,
      updatedAt: nowIso(),
    });
  });
  await batch.commit();
  return listAllPastorais();
}

/** Todas as pastorais cadastradas no Firestore, ordenadas por `order`. */
export async function listAllPastorais(): Promise<PastoralDoc[]> {
  const snapshot = await firestore.collection(COLLECTION).get();
  const docs = snapshot.docs.map(fromSnapshot).filter((p): p is PastoralDoc => p !== null);
  return docs.sort((a, b) => a.order - b.order);
}

/** Apenas as pastorais visíveis (hidden !== true), para a página pública. */
export async function listVisiblePastorais(): Promise<PastoralDoc[]> {
  const all = await listAllPastorais();
  return all.filter((p) => !p.hidden);
}

export async function getPastoralDoc(id: string): Promise<PastoralDoc | null> {
  const snapshot = await firestore.collection(COLLECTION).doc(id).get();
  if (!snapshot.exists) return null;
  return fromSnapshot(snapshot);
}

/** Maior `order` atual + 1, para que uma nova pastoral entre no fim da lista. */
async function nextOrder(): Promise<number> {
  const all = await listAllPastorais();
  if (all.length === 0) return 0;
  return Math.max(...all.map((p) => p.order)) + 1;
}

export async function createPastoral(input: {
  title: string;
  subtitle?: string;
  summary: string;
  updatedBy?: string;
}): Promise<PastoralDoc> {
  const order = await nextOrder();
  const docData: PastoralInput = {
    title: input.title,
    summary: input.summary,
    order,
    hidden: false,
    updatedAt: nowIso(),
    ...(input.subtitle ? { subtitle: input.subtitle } : {}),
    ...(input.updatedBy ? { updatedBy: input.updatedBy } : {}),
  };
  const ref = await firestore.collection(COLLECTION).add(docData);
  return { id: ref.id, ...docData };
}

export async function updatePastoral(
  id: string,
  patch: Partial<Pick<PastoralDoc, "title" | "subtitle" | "summary" | "hidden" | "order">>,
  updatedBy?: string
): Promise<PastoralDoc | null> {
  const ref = firestore.collection(COLLECTION).doc(id);
  const existing = await ref.get();
  if (!existing.exists) return null;

  const update: Record<string, unknown> = {};
  if (patch.title !== undefined) update.title = patch.title;
  if (patch.summary !== undefined) update.summary = patch.summary;
  if (patch.hidden !== undefined) update.hidden = patch.hidden;
  if (patch.order !== undefined) update.order = patch.order;
  if (patch.subtitle !== undefined) {
    update.subtitle = patch.subtitle;
  }
  update.updatedAt = nowIso();
  if (updatedBy) update.updatedBy = updatedBy;

  await ref.update(update);
  const updated = await ref.get();
  return fromSnapshot(updated);
}

/** Atualiza o campo `order` de várias pastorais de uma vez (drag/reorder). */
export async function reorderPastorais(
  orderedIds: string[]
): Promise<PastoralDoc[]> {
  const batch = firestore.batch();
  orderedIds.forEach((id, index) => {
    batch.update(firestore.collection(COLLECTION).doc(id), { order: index });
  });
  await batch.commit();
  return listAllPastorais();
}

export async function deletePastoral(id: string): Promise<boolean> {
  const ref = firestore.collection(COLLECTION).doc(id);
  const existing = await ref.get();
  if (!existing.exists) return false;
  await ref.delete();
  return true;
}
