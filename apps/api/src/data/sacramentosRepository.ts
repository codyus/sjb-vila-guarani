/**
 * Camada de acesso à coleção Firestore `sacramentos`, gerenciável pelo
 * admin (pedido do Alexandre na revisão da PR da página /sacramentos:
 * "preciso que tenhamos gerenciador para estes textos, isoladamente").
 * Coleção própria e isolada — não reaproveita nem mistura com
 * `pastorais`. Enquanto a coleção estiver vazia, a rota pública
 * (routes/sacramentos.ts) cai de volta para o conteúdo estático que já
 * existia em SacramentosView.tsx.
 */
import { firestore } from "../firebaseAdmin";
import { nowIso } from "../services/optimisticConcurrency";

const COLLECTION = "sacramentos";

export interface SacramentoDoc {
  id: string;
  nome: string;
  slug: string;
  descricao: string;
  requisitos: string[];
  order: number;
  hidden: boolean;
  /** ISO string da última escrita — usado para detectar sobrescritas concorrentes. */
  updatedAt?: string;
  /** E-mail de quem fez a última escrita. */
  updatedBy?: string;
}

type SacramentoInput = {
  nome: string;
  slug: string;
  descricao: string;
  requisitos: string[];
  order: number;
  hidden: boolean;
  updatedAt?: string;
  updatedBy?: string;
};

/**
 * Conteúdo estático atual (o mesmo que estava hardcoded em
 * SacramentosView.tsx) — fonte usada apenas para popular a coleção na
 * primeira leitura, enquanto ela estiver vazia.
 */
const STATIC_SACRAMENTOS: Array<Omit<SacramentoInput, "order" | "hidden">> = [
  {
    nome: "Batismo",
    slug: "batismo",
    descricao:
      "Primeiro dos sacramentos da iniciação cristã: marca a entrada da pessoa na comunidade da Igreja e o perdão do pecado original. Pode ser recebido por crianças (com o compromisso de educação na fé pelos pais e padrinhos) ou por adultos, após preparação adequada.",
    requisitos: [
      "Certidão de nascimento do batizando (original e cópia)",
      "Documento de identidade dos pais",
      "Pelo menos um padrinho ou madrinha, católico(a) e crismado(a)",
      "Participação no encontro de preparação para os pais e padrinhos",
    ],
  },
  {
    nome: "Primeira Eucaristia",
    slug: "primeira-eucaristia",
    descricao:
      "Sacramento em que o cristão recebe, pela primeira vez, o Corpo e o Sangue de Cristo na Santa Missa. É precedida por um período de catequese que aprofunda a fé e prepara a criança ou o adulto para essa celebração.",
    requisitos: [
      "Certidão de batismo",
      "Participação assídua na catequese preparatória",
      "Idade mínima conforme orientação da catequese paroquial",
      "Ficha de inscrição preenchida na secretaria",
    ],
  },
  {
    nome: "Crisma (Confirmação)",
    slug: "crisma",
    descricao:
      "Sacramento que fortalece e sela os dons recebidos no Batismo, confirmando o cristão na fé e enviando-o para viver e testemunhar o Evangelho. Exige um período de catequese específica para adolescentes, jovens ou adultos.",
    requisitos: [
      "Certidão de batismo",
      "Certidão de Primeira Eucaristia",
      "Participação na catequese de Crisma",
      "Um padrinho ou madrinha crismado(a)",
    ],
  },
  {
    nome: "Matrimônio",
    slug: "matrimonio",
    descricao:
      "Sacramento pelo qual um homem e uma mulher batizados se unem em aliança de vida e amor diante de Deus e da comunidade. A preparação inclui entrevista com o padre e um curso de preparação para o casamento (noivos).",
    requisitos: [
      "Certidões de batismo atualizadas (emitidas há menos de 6 meses)",
      "Certidão de crisma dos dois noivos",
      "Documento de identidade e certidão de nascimento ou casamento civil",
      "Participação no curso de preparação para noivos",
      "Agendamento prévio com a secretaria paroquial",
    ],
  },
  {
    nome: "Confissão / Reconciliação",
    slug: "confissao",
    descricao:
      "Sacramento do perdão: o fiel reconhece seus pecados diante do padre e recebe a absolvição, reconciliando-se com Deus e com a Igreja. Pode ser recebido sempre que necessário, nos horários de atendimento ou mediante agendamento.",
    requisitos: [
      "Nenhum documento é exigido",
      "Recomenda-se um breve exame de consciência antes da confissão",
      "Consulte a secretaria paroquial para os horários de confissão disponíveis",
    ],
  },
];

function fromSnapshot(
  doc: FirebaseFirestore.QueryDocumentSnapshot | FirebaseFirestore.DocumentSnapshot
): SacramentoDoc | null {
  const data = doc.data();
  if (!data) return null;
  const requisitos = Array.isArray(data.requisitos)
    ? data.requisitos.filter((item): item is string => typeof item === "string")
    : [];
  return {
    id: doc.id,
    nome: String(data.nome ?? ""),
    slug: String(data.slug ?? ""),
    descricao: String(data.descricao ?? ""),
    requisitos,
    order: typeof data.order === "number" ? data.order : 0,
    hidden: Boolean(data.hidden),
    updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : undefined,
    updatedBy: typeof data.updatedBy === "string" ? data.updatedBy : undefined,
  };
}

/**
 * Importa os cinco textos estáticos atuais quando a coleção
 * administrável ainda está vazia. Isso mantém o conteúdo público
 * existente editável no painel, sem perder nenhuma informação da
 * versão hardcoded original (SacramentosView.tsx).
 */
export async function seedSacramentosFromStatic(): Promise<SacramentoDoc[]> {
  const existing = await firestore.collection(COLLECTION).get();
  if (!existing.empty) {
    return listAllSacramentos();
  }

  const batch = firestore.batch();
  STATIC_SACRAMENTOS.forEach((sacramento, index) => {
    const ref = firestore.collection(COLLECTION).doc(sacramento.slug);
    batch.set(ref, {
      nome: sacramento.nome,
      slug: sacramento.slug,
      descricao: sacramento.descricao,
      requisitos: sacramento.requisitos,
      order: index,
      hidden: false,
      updatedAt: nowIso(),
    });
  });
  await batch.commit();
  return listAllSacramentos();
}

/** Todos os sacramentos cadastrados no Firestore, ordenados por `order`. */
export async function listAllSacramentos(): Promise<SacramentoDoc[]> {
  const snapshot = await firestore.collection(COLLECTION).get();
  const docs = snapshot.docs.map(fromSnapshot).filter((s): s is SacramentoDoc => s !== null);
  return docs.sort((a, b) => a.order - b.order);
}

/** Apenas os sacramentos visíveis (hidden !== true), para a página pública. */
export async function listVisibleSacramentos(): Promise<SacramentoDoc[]> {
  const all = await listAllSacramentos();
  return all.filter((s) => !s.hidden);
}

export async function getSacramentoDoc(id: string): Promise<SacramentoDoc | null> {
  const snapshot = await firestore.collection(COLLECTION).doc(id).get();
  if (!snapshot.exists) return null;
  return fromSnapshot(snapshot);
}

/** Maior `order` atual + 1, para que um novo sacramento entre no fim da lista. */
async function nextOrder(): Promise<number> {
  const all = await listAllSacramentos();
  if (all.length === 0) return 0;
  return Math.max(...all.map((s) => s.order)) + 1;
}

export async function createSacramento(input: {
  nome: string;
  slug: string;
  descricao: string;
  requisitos: string[];
  updatedBy?: string;
}): Promise<SacramentoDoc> {
  const order = await nextOrder();
  const docData: SacramentoInput = {
    nome: input.nome,
    slug: input.slug,
    descricao: input.descricao,
    requisitos: input.requisitos,
    order,
    hidden: false,
    updatedAt: nowIso(),
    ...(input.updatedBy ? { updatedBy: input.updatedBy } : {}),
  };
  const ref = await firestore.collection(COLLECTION).add(docData);
  return { id: ref.id, ...docData };
}

export async function updateSacramento(
  id: string,
  patch: Partial<Pick<SacramentoDoc, "nome" | "slug" | "descricao" | "requisitos" | "hidden" | "order">>,
  updatedBy?: string
): Promise<SacramentoDoc | null> {
  const ref = firestore.collection(COLLECTION).doc(id);
  const existing = await ref.get();
  if (!existing.exists) return null;

  const update: Record<string, unknown> = {};
  if (patch.nome !== undefined) update.nome = patch.nome;
  if (patch.slug !== undefined) update.slug = patch.slug;
  if (patch.descricao !== undefined) update.descricao = patch.descricao;
  if (patch.requisitos !== undefined) update.requisitos = patch.requisitos;
  if (patch.hidden !== undefined) update.hidden = patch.hidden;
  if (patch.order !== undefined) update.order = patch.order;
  update.updatedAt = nowIso();
  if (updatedBy) update.updatedBy = updatedBy;

  await ref.update(update);
  const updated = await ref.get();
  return fromSnapshot(updated);
}

/** Atualiza o campo `order` de vários sacramentos de uma vez (drag/reorder). */
export async function reorderSacramentos(orderedIds: string[]): Promise<SacramentoDoc[]> {
  const batch = firestore.batch();
  orderedIds.forEach((id, index) => {
    batch.update(firestore.collection(COLLECTION).doc(id), { order: index });
  });
  await batch.commit();
  return listAllSacramentos();
}

export async function deleteSacramento(id: string): Promise<boolean> {
  const ref = firestore.collection(COLLECTION).doc(id);
  const existing = await ref.get();
  if (!existing.exists) return false;
  await ref.delete();
  return true;
}
