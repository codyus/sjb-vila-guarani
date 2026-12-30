/**
 * Camada de acesso à coleção Firestore `superadmins`, que já é o
 * mecanismo existente de permissão administrativa (consumido por
 * middleware/auth.ts). Esta feature de "gerenciamento de usuários
 * administrativos" não cria um mecanismo novo: ela só expõe uma UI/API
 * de CRUD sobre essa mesma coleção, documento por e-mail, com um campo
 * `role: 'admin' | 'superadmin'`.
 *
 * Documentos antigos sem o campo `role` são tratados como
 * 'superadmin' (mesma regra de compatibilidade do middleware), tanto
 * ao listar quanto ao calcular se é seguro remover um superadmin (não
 * travar o sistema sem nenhum superadmin restante).
 */
import { firestore } from "../firebaseAdmin";

const COLLECTION = "superadmins";

export type AdminRole = "admin" | "superadmin";

export interface AdminUserDoc {
  /** O e-mail é o próprio id do documento. */
  id: string;
  email: string;
  role: AdminRole;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
  lastAccessAt?: string;
}

function roleFromData(data: FirebaseFirestore.DocumentData | undefined): AdminRole {
  // Documentos antigos sem `role` são superadmin, por compatibilidade
  // (mesma regra usada em middleware/auth.ts).
  const role = data?.role;
  return role === "admin" ? "admin" : "superadmin";
}

function fromSnapshot(doc: FirebaseFirestore.QueryDocumentSnapshot | FirebaseFirestore.DocumentSnapshot): AdminUserDoc | null {
  const data = doc.data();
  if (!data) return null;
  return {
    id: doc.id,
    email: doc.id,
    role: roleFromData(data),
    createdAt: typeof data.createdAt === "string" ? data.createdAt : undefined,
    createdBy: typeof data.createdBy === "string" ? data.createdBy : undefined,
    updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : undefined,
    updatedBy: typeof data.updatedBy === "string" ? data.updatedBy : undefined,
    lastAccessAt: typeof data.lastAccessAt === "string" ? data.lastAccessAt : undefined,
  };
}

/** Todos os usuários administrativos cadastrados, ordenados por e-mail. */
export async function listAdminUsers(): Promise<AdminUserDoc[]> {
  const snapshot = await firestore.collection(COLLECTION).get();
  const docs = snapshot.docs.map(fromSnapshot).filter((u): u is AdminUserDoc => u !== null);
  return docs.sort((a, b) => a.email.localeCompare(b.email));
}

export async function getAdminUser(email: string): Promise<AdminUserDoc | null> {
  const snapshot = await firestore.collection(COLLECTION).doc(email).get();
  if (!snapshot.exists) return null;
  return fromSnapshot(snapshot);
}

/** Quantidade de documentos com papel efetivo `superadmin` (considerando o fallback legado). */
export async function countSuperAdmins(): Promise<number> {
  const all = await listAdminUsers();
  return all.filter((u) => u.role === "superadmin").length;
}

export async function createAdminUser(input: { email: string; role: AdminRole; createdBy?: string }): Promise<AdminUserDoc> {
  const ref = firestore.collection(COLLECTION).doc(input.email);
  const now = new Date().toISOString();
  const docData: Record<string, unknown> = {
    role: input.role,
    createdAt: now,
    updatedAt: now,
    ...(input.createdBy ? { createdBy: input.createdBy, updatedBy: input.createdBy } : {}),
  };
  await ref.set(docData);
  return { id: input.email, email: input.email, role: input.role, createdAt: now, updatedAt: now, createdBy: input.createdBy, updatedBy: input.createdBy };
}

export async function updateAdminUserRole(email: string, role: AdminRole, updatedBy?: string): Promise<AdminUserDoc | null> {
  const ref = firestore.collection(COLLECTION).doc(email);
  const existing = await ref.get();
  if (!existing.exists) return null;
  const now = new Date().toISOString();
  await ref.update({ role, updatedAt: now, ...(updatedBy ? { updatedBy } : {}) });
  const updated = await ref.get();
  return fromSnapshot(updated);
}

/** Revoga o acesso administrativo (remove o documento). Não mexe na conta do Firebase Auth. */
export async function deleteAdminUser(email: string): Promise<boolean> {
  const ref = firestore.collection(COLLECTION).doc(email);
  const existing = await ref.get();
  if (!existing.exists) return false;
  await ref.delete();
  return true;
}
