/**
 * Camada de acesso à coleção Firestore `atendimentos` — chamados
 * internos abertos por qualquer admin (ex: "quero ordenar pastorais
 * alfabeticamente") e tratados por superadministradores. Cada
 * documento guarda a thread inteira (mensagens) embutida: o volume
 * esperado é baixo (uso interno, poucos admins), então não precisa de
 * subcoleção.
 *
 * Dois flags de notificação, ambos de granularidade simples (time
 * pequeno, não por usuário individual):
 * - `vistoPorSuperadmin`: vira true quando QUALQUER superadmin abre o
 *   atendimento — dirige o badge "novo chamado" pros superadmins.
 * - `vistoPeloCriador`: vira false quando o chamado é encerrado, e
 *   true de novo quando o criador abre o detalhe — dirige o badge de
 *   "seu chamado foi atendido" pra quem abriu.
 */
import { FieldValue } from "firebase-admin/firestore";
import { firestore } from "../firebaseAdmin";
import type { AdminRole } from "../middleware/auth";

const COLLECTION = "atendimentos";

export type AtendimentoStatus = "aberto" | "encerrado";

export interface AtendimentoMensagem {
  autor: string;
  autorRole?: AdminRole;
  texto: string;
  criadoEm: string;
}

export interface AtendimentoDoc {
  id: string;
  titulo: string;
  descricao: string;
  criadoPor: string;
  criadoPorRole?: AdminRole;
  status: AtendimentoStatus;
  criadoEm: string;
  atualizadoEm: string;
  mensagens: AtendimentoMensagem[];
  encerradoPor?: string;
  encerradoEm?: string;
  mensagemEncerramento?: string;
  vistoPorSuperadmin: boolean;
  vistoPeloCriador: boolean;
}

function fromSnapshot(doc: FirebaseFirestore.QueryDocumentSnapshot | FirebaseFirestore.DocumentSnapshot): AtendimentoDoc | null {
  const data = doc.data();
  if (!data) return null;
  return {
    id: doc.id,
    titulo: typeof data.titulo === "string" ? data.titulo : "",
    descricao: typeof data.descricao === "string" ? data.descricao : "",
    criadoPor: typeof data.criadoPor === "string" ? data.criadoPor : "",
    criadoPorRole: data.criadoPorRole as AdminRole | undefined,
    status: data.status === "encerrado" ? "encerrado" : "aberto",
    criadoEm: typeof data.criadoEm === "string" ? data.criadoEm : new Date(0).toISOString(),
    atualizadoEm: typeof data.atualizadoEm === "string" ? data.atualizadoEm : new Date(0).toISOString(),
    mensagens: Array.isArray(data.mensagens) ? (data.mensagens as AtendimentoMensagem[]) : [],
    encerradoPor: typeof data.encerradoPor === "string" ? data.encerradoPor : undefined,
    encerradoEm: typeof data.encerradoEm === "string" ? data.encerradoEm : undefined,
    mensagemEncerramento: typeof data.mensagemEncerramento === "string" ? data.mensagemEncerramento : undefined,
    vistoPorSuperadmin: data.vistoPorSuperadmin === true,
    vistoPeloCriador: data.vistoPeloCriador !== false,
  };
}

export async function createAtendimento(input: {
  titulo: string;
  descricao: string;
  criadoPor: string;
  criadoPorRole?: AdminRole;
}): Promise<AtendimentoDoc> {
  const now = new Date().toISOString();
  const ref = firestore.collection(COLLECTION).doc();
  const docData = {
    titulo: input.titulo,
    descricao: input.descricao,
    criadoPor: input.criadoPor,
    criadoPorRole: input.criadoPorRole ?? null,
    status: "aberto" as const,
    criadoEm: now,
    atualizadoEm: now,
    mensagens: [] as AtendimentoMensagem[],
    vistoPorSuperadmin: false,
    vistoPeloCriador: true,
  };
  await ref.set(docData);
  return { id: ref.id, ...docData, criadoPorRole: input.criadoPorRole, encerradoPor: undefined, encerradoEm: undefined, mensagemEncerramento: undefined };
}

/** Superadmin vê tudo; admin comum só os que ele mesmo abriu. */
export async function listAtendimentos(opts: { apenasCriadoPor?: string }): Promise<AtendimentoDoc[]> {
  let query: FirebaseFirestore.Query = firestore.collection(COLLECTION);
  if (opts.apenasCriadoPor) {
    query = query.where("criadoPor", "==", opts.apenasCriadoPor);
  }
  const snapshot = await query.get();
  const docs = snapshot.docs.map(fromSnapshot).filter((d): d is AtendimentoDoc => d !== null);
  return docs.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
}

export async function getAtendimento(id: string): Promise<AtendimentoDoc | null> {
  const snapshot = await firestore.collection(COLLECTION).doc(id).get();
  if (!snapshot.exists) return null;
  return fromSnapshot(snapshot);
}

export async function addMensagem(id: string, mensagem: AtendimentoMensagem): Promise<AtendimentoDoc | null> {
  const ref = firestore.collection(COLLECTION).doc(id);
  const existing = await ref.get();
  if (!existing.exists) return null;
  await ref.update({
    mensagens: FieldValue.arrayUnion(mensagem),
    atualizadoEm: mensagem.criadoEm,
  });
  return fromSnapshot(await ref.get());
}

export async function encerrarAtendimento(
  id: string,
  input: { encerradoPor: string; encerradoPorRole?: AdminRole; mensagem: string },
): Promise<AtendimentoDoc | null> {
  const ref = firestore.collection(COLLECTION).doc(id);
  const existing = await ref.get();
  if (!existing.exists) return null;
  const now = new Date().toISOString();
  const mensagem: AtendimentoMensagem = {
    autor: input.encerradoPor,
    autorRole: input.encerradoPorRole,
    texto: input.mensagem,
    criadoEm: now,
  };
  await ref.update({
    status: "encerrado",
    encerradoPor: input.encerradoPor,
    encerradoEm: now,
    mensagemEncerramento: input.mensagem,
    mensagens: FieldValue.arrayUnion(mensagem),
    atualizadoEm: now,
    vistoPeloCriador: false,
  });
  return fromSnapshot(await ref.get());
}

export async function marcarVistoPorSuperadmin(id: string): Promise<void> {
  await firestore.collection(COLLECTION).doc(id).update({ vistoPorSuperadmin: true });
}

export async function marcarVistoPeloCriador(id: string): Promise<void> {
  await firestore.collection(COLLECTION).doc(id).update({ vistoPeloCriador: true });
}

export interface AtendimentosResumo {
  /** Só relevante pra superadmin: chamados abertos que nenhum superadmin viu ainda. */
  abertosNaoVistos: number;
  /** Chamados encerrados criados por este usuário que ele ainda não viu. */
  encerradosNaoVistosPeloCriador: number;
}

export async function resumoAtendimentos(opts: { email: string; isSuperAdmin: boolean }): Promise<AtendimentosResumo> {
  const [abertosSnap, encerradosSnap] = await Promise.all([
    opts.isSuperAdmin
      ? firestore.collection(COLLECTION).where("status", "==", "aberto").where("vistoPorSuperadmin", "==", false).get()
      : Promise.resolve(null),
    firestore
      .collection(COLLECTION)
      .where("criadoPor", "==", opts.email)
      .where("status", "==", "encerrado")
      .where("vistoPeloCriador", "==", false)
      .get(),
  ]);
  return {
    abertosNaoVistos: abertosSnap?.size ?? 0,
    encerradosNaoVistosPeloCriador: encerradosSnap.size,
  };
}
