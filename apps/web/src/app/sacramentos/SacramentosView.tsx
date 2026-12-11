import { getMenu } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import PageBanner from "@/components/page-banner/PageBanner";
import BreadcrumbSchema from "@/components/structured-data/BreadcrumbSchema";
import styles from "./sacramentos.module.css";

interface Sacramento {
  id: string;
  title: string;
  description: string;
  requirements: string[];
}

/**
 * Conteúdo institucional estático dos cinco sacramentos. Não há CMS/admin
 * para esta página (diferente de Pastorais/Missa Presencial): é um resumo
 * genérico e correto, sem datas específicas de catequese (que variam a
 * cada ano) — para o calendário atual a própria página direciona à
 * secretaria paroquial e ao WhatsApp/telefone já usados no resto do site.
 */
const SACRAMENTOS: Sacramento[] = [
  {
    id: "batismo",
    title: "Batismo",
    description:
      "Primeiro dos sacramentos da iniciação cristã: marca a entrada da pessoa na comunidade da Igreja e o perdão do pecado original. Pode ser recebido por crianças (com o compromisso de educação na fé pelos pais e padrinhos) ou por adultos, após preparação adequada.",
    requirements: [
      "Certidão de nascimento do batizando (original e cópia)",
      "Documento de identidade dos pais",
      "Pelo menos um padrinho ou madrinha, católico(a) e crismado(a)",
      "Participação no encontro de preparação para os pais e padrinhos",
    ],
  },
  {
    id: "primeira-eucaristia",
    title: "Primeira Eucaristia",
    description:
      "Sacramento em que o cristão recebe, pela primeira vez, o Corpo e o Sangue de Cristo na Santa Missa. É precedida por um período de catequese que aprofunda a fé e prepara a criança ou o adulto para essa celebração.",
    requirements: [
      "Certidão de batismo",
      "Participação assídua na catequese preparatória",
      "Idade mínima conforme orientação da catequese paroquial",
      "Ficha de inscrição preenchida na secretaria",
    ],
  },
  {
    id: "crisma",
    title: "Crisma (Confirmação)",
    description:
      "Sacramento que fortalece e sela os dons recebidos no Batismo, confirmando o cristão na fé e enviando-o para viver e testemunhar o Evangelho. Exige um período de catequese específica para adolescentes, jovens ou adultos.",
    requirements: [
      "Certidão de batismo",
      "Certidão de Primeira Eucaristia",
      "Participação na catequese de Crisma",
      "Um padrinho ou madrinha crismado(a)",
    ],
  },
  {
    id: "matrimonio",
    title: "Matrimônio",
    description:
      "Sacramento pelo qual um homem e uma mulher batizados se unem em aliança de vida e amor diante de Deus e da comunidade. A preparação inclui entrevista com o padre e um curso de preparação para o casamento (noivos).",
    requirements: [
      "Certidões de batismo atualizadas (emitidas há menos de 6 meses)",
      "Certidão de crisma dos dois noivos",
      "Documento de identidade e certidão de nascimento ou casamento civil",
      "Participação no curso de preparação para noivos",
      "Agendamento prévio com a secretaria paroquial",
    ],
  },
  {
    id: "confissao",
    title: "Confissão / Reconciliação",
    description:
      "Sacramento do perdão: o fiel reconhece seus pecados diante do padre e recebe a absolvição, reconciliando-se com Deus e com a Igreja. Pode ser recebido sempre que necessário, nos horários de atendimento ou mediante agendamento.",
    requirements: [
      "Nenhum documento é exigido",
      "Recomenda-se um breve exame de consciência antes da confissão",
      "Consulte a secretaria paroquial para os horários de confissão disponíveis",
    ],
  },
];

const TOP_BORDER_CLASSES = [styles.topAccent, styles.topGold, undefined];

/**
 * Componente de servidor que monta a página de Sacramentos. Segue o mesmo
 * padrão de Pastorais/Missa Presencial (header/footer vindos de /api/menu,
 * breadcrumb em JSON-LD), mas o conteúdo dos sacramentos é estático porque
 * não há necessidade de edição via admin para este conteúdo institucional.
 */
export default async function SacramentosView() {
  const menu = await getMenu();
  const whatsappDigits = menu.topBar.whatsapp.replace(/\D/g, "");
  const whatsappHref = `https://wa.me/55${whatsappDigits}`;

  const breadcrumbs = [
    { name: "Home", item: "/" },
    { name: "Sacramentos", item: "/sacramentos" },
  ];

  return (
    <>
      <BreadcrumbSchema items={breadcrumbs} />
      <SiteHeader menu={menu} />
      <main>
        <PageBanner
          eyebrow="Vida sacramental"
          title="Sacramentos"
          subtitle="Batismo, Primeira Eucaristia, Crisma, Matrimônio e Confissão: conheça cada sacramento e saiba como se inscrever."
        />
        <div className={styles.intro}>
          <p>
            Os sacramentos são sinais visíveis da graça de Deus na vida da comunidade.
            Abaixo você encontra um resumo de cada um, os documentos geralmente
            exigidos e como dar o primeiro passo para recebê-lo. Datas e turmas de
            preparação variam a cada ano: consulte a secretaria paroquial para o
            calendário atual.
          </p>
        </div>
        <div className={styles.grid}>
          {SACRAMENTOS.map((sacramento, index) => (
            <article key={sacramento.id} id={sacramento.id} className={`${styles.card} ${TOP_BORDER_CLASSES[index % TOP_BORDER_CLASSES.length] ?? ""}`}>
              <h2 className={styles.title}>{sacramento.title}</h2>
              <p className={styles.description}>{sacramento.description}</p>
              <p className={styles.requirementsTitle}>Documentos/requisitos geralmente exigidos</p>
              <ul className={styles.requirementsList}>
                {sacramento.requirements.map((requirement) => (
                  <li key={requirement}>{requirement}</li>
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
            <div className={styles.ctaLinks}>
              <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className={styles.ctaLink}>
                Whatsapp {menu.topBar.whatsapp}
              </a>
              <a href={`tel:${menu.topBar.phone.replace(/\D/g, "")}`} className={styles.ctaLink}>
                Telefone {menu.topBar.phone}
              </a>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
