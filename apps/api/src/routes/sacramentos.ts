import { Router } from "express";
import { getSacramentoDoc, listVisibleSacramentos } from "../data/sacramentosRepository";

const router = Router();

/**
 * Conteúdo institucional estático dos cinco sacramentos, usado como
 * fallback enquanto a coleção Firestore `sacramentos` ainda estiver
 * vazia (mesmo texto que já existia hardcoded em SacramentosView.tsx,
 * antes do gerenciador admin existir).
 */
const STATIC_FALLBACK = [
  {
    id: "batismo",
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
    id: "primeira-eucaristia",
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
    id: "crisma",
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
    id: "matrimonio",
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
    id: "confissao",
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

/**
 * Lista os sacramentos para a página pública. Fonte de verdade é a
 * coleção Firestore `sacramentos` (gerenciável pelo admin, isolada de
 * `pastorais`); enquanto não houver NENHUM documento cadastrado ali,
 * cai de volta para o conteúdo estático que já existia na página —
 * assim a página pública nunca fica vazia só porque o admin ainda não
 * cadastrou nada.
 */
router.get("/", async (_req, res) => {
  try {
    const fromFirestore = await listVisibleSacramentos();
    if (fromFirestore.length > 0) {
      res.json(
        fromFirestore.map((s) => ({
          id: s.id,
          nome: s.nome,
          slug: s.slug,
          descricao: s.descricao,
          requisitos: s.requisitos,
        }))
      );
      return;
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("Falha ao ler sacramentos do Firestore, usando fallback:", error);
  }

  res.json(STATIC_FALLBACK);
});

router.get("/:id", async (req, res) => {
  try {
    const fromFirestore = await getSacramentoDoc(req.params.id);
    if (fromFirestore && !fromFirestore.hidden) {
      res.json({
        id: fromFirestore.id,
        nome: fromFirestore.nome,
        slug: fromFirestore.slug,
        descricao: fromFirestore.descricao,
        requisitos: fromFirestore.requisitos,
      });
      return;
    }
    if (fromFirestore) {
      // Existe no Firestore mas está oculto: tratamos como não
      // encontrado para a página pública.
      res.status(404).json({ error: "Sacramento não encontrado" });
      return;
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("Falha ao ler sacramento do Firestore, usando fallback:", error);
  }

  const fallback = STATIC_FALLBACK.find((s) => s.id === req.params.id);
  if (!fallback) {
    res.status(404).json({ error: "Sacramento não encontrado" });
    return;
  }
  res.json(fallback);
});

export default router;
