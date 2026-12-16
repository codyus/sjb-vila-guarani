import Link from "next/link";
import { getMenu, getSacramentos } from "@/lib/api";
import type { Sacramento } from "@/lib/types";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import PageBanner from "@/components/page-banner/PageBanner";
import BreadcrumbSchema from "@/components/structured-data/BreadcrumbSchema";
import FAQSchema, { FAQItem } from "@/components/structured-data/FAQSchema";
import SacramentosCtaLinks from "./SacramentosCtaLinks";
import styles from "./sacramentos.module.css";

/**
 * Foto do altar com a cruz e a imagem de Nossa Senhora, usada como hero da
 * página de Sacramentos (pedido do Alexandre em 12/12/2026). Hospedada no
 * bucket de mídia (mesmo pipeline de upload/WebP do admin — ver
 * apps/api/src/services/mediaStorage.ts), não é um asset estático do app.
 */
const HERO_IMAGE_URL =
  "https://storage.googleapis.com/paroquia-sbj-vila-guarani-media/sacramentos/0dba9fc0-9ea7-419e-b1d0-30e42541b8e7.webp";

/**
 * Conteúdo institucional estático dos cinco sacramentos, usado apenas como
 * fallback caso a API (coleção Firestore `sacramentos`, gerenciável pelo
 * admin — ver apps/api/src/data/sacramentosRepository.ts) esteja
 * indisponível. Em condições normais o conteúdo vem de getSacramentos().
 */
const SACRAMENTOS_FALLBACK: Sacramento[] = [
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

const TOP_BORDER_CLASSES = [styles.topAccent, styles.topGold, undefined];

/**
 * Componente de servidor que monta a página de Sacramentos. Segue o mesmo
 * padrão de Pastorais/Missa Presencial: header/footer vindos de /api/menu e
 * conteúdo principal vindo da API pública /api/sacramentos (coleção
 * Firestore `sacramentos`, editável pelo admin). Se a API falhar, cai no
 * conteúdo estático de SACRAMENTOS_FALLBACK — mesma filosofia do restante
 * do site.
 */
export default async function SacramentosView() {
  const menu = await getMenu();
  const whatsappDigits = menu.topBar.whatsapp.replace(/\D/g, "");
  const whatsappHref = `https://wa.me/55${whatsappDigits}`;

  let sacramentos: Sacramento[];
  try {
    sacramentos = await getSacramentos();
    if (!sacramentos || sacramentos.length === 0) {
      sacramentos = SACRAMENTOS_FALLBACK;
    }
  } catch (error) {
    console.error("Falha ao buscar /api/sacramentos, usando fallback estático.", error);
    sacramentos = SACRAMENTOS_FALLBACK;
  }

  const breadcrumbs = [
    { name: "Home", item: "/" },
    { name: "Sacramentos", item: "/sacramentos" },
  ];

  /**
   * Perguntas/respostas montadas a partir do conteúdo real já exibido na
   * página: cada sacramento já tem uma descrição ("O que é") e uma lista de
   * requisitos ("Quais documentos") renderizadas acima; aqui só reaproveitamos
   * esse mesmo texto, sem criar conteúdo novo, mais a pergunta sobre como se
   * inscrever (parágrafo do CTA logo abaixo dos cards).
   */
  const faqItems: FAQItem[] = [
    ...sacramentos.flatMap((sacramento): FAQItem[] => [
      { question: `O que é o sacramento de ${sacramento.nome}?`, answer: sacramento.descricao },
      {
        question: `Quais documentos/requisitos são geralmente exigidos para ${sacramento.nome}?`,
        answer: sacramento.requisitos.join("; "),
      },
    ]),
    {
      question: "Como se inscrever para um sacramento?",
      answer: `Para agendar ou tirar dúvidas sobre qualquer sacramento, fale com a secretaria paroquial pelo telefone ${menu.topBar.phone} ou WhatsApp ${menu.topBar.whatsapp}, ou compareça pessoalmente em ${menu.topBar.address}.`,
    },
  ];

  return (
    <>
      <BreadcrumbSchema items={breadcrumbs} />
      <FAQSchema items={faqItems} />
      <SiteHeader menu={menu} />
      <main>
        <PageBanner
          eyebrow="Vida sacramental"
          title="Sacramentos"
          subtitle="Batismo, Primeira Eucaristia, Crisma, Matrimônio e Confissão: conheça cada sacramento e saiba como se inscrever."
          backgroundImage={HERO_IMAGE_URL}
          backgroundAlt="Altar da paróquia com a cruz, velas e a imagem de Nossa Senhora"
          showPattern={false}
        />
        <div className={styles.intro}>
          <p>
            Os sacramentos são sinais visíveis da graça de Deus na vida da comunidade.
            Abaixo você encontra um resumo de cada um, os documentos geralmente
            exigidos e como dar o primeiro passo para recebê-lo. Datas e turmas de
            preparação variam a cada ano: consulte a secretaria paroquial para o
            calendário atual.
          </p>
          <p>
            Muitos sacramentos são celebrados durante a{" "}
            <Link href="/missa-presencial">Missa Presencial</Link>: confira os
            horários. E se você quer se aprofundar na vida da comunidade entre
            uma preparação e outra, conheça também as nossas{" "}
            <Link href="/pastorais">Pastorais e Movimentos</Link>.
          </p>
        </div>
        <div className={styles.grid}>
          {sacramentos.map((sacramento, index) => (
            <article key={sacramento.id} id={sacramento.slug || sacramento.id} className={`${styles.card} ${TOP_BORDER_CLASSES[index % TOP_BORDER_CLASSES.length] ?? ""}`}>
              <h2 className={styles.title}>{sacramento.nome}</h2>
              <p className={styles.description}>{sacramento.descricao}</p>
              <p className={styles.requirementsTitle}>Documentos/requisitos geralmente exigidos</p>
              <ul className={styles.requirementsList}>
                {sacramento.requisitos.map((requisito) => (
                  <li key={requisito}>{requisito}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <div className={styles.cta}>
          <div className={styles.ctaBox}>
            <h2>Como se inscrever</h2>
            <p>
              Para agendar ou tirar dúvidas sobre qualquer sacramento, fale com a
              secretaria paroquial pelo telefone ou WhatsApp abaixo, ou compareça
              pessoalmente em {menu.topBar.address}.
            </p>
            <SacramentosCtaLinks
              whatsappHref={whatsappHref}
              whatsappLabel={menu.topBar.whatsapp}
              phoneHref={`tel:${menu.topBar.phone.replace(/\D/g, "")}`}
              phoneLabel={menu.topBar.phone}
            />
          </div>
        </div>
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
