/**
 * Servidor MCP (Model Context Protocol) somente leitura, expondo o
 * conteúdo público do site da Paróquia São João Batista da Vila
 * Guarani para agentes de IA.
 *
 * Reaproveita exatamente as mesmas funções de acesso a dados usadas
 * pelas rotas REST públicas (routes/menu.ts, routes/missaPresencial.ts,
 * routes/pastorais.ts, routes/sacramentos.ts, routes/posts.ts) — sem
 * duplicar lógica de negócio e sem fazer chamadas HTTP internas.
 *
 * Nenhuma tool aqui escreve dados nem expõe funcionalidade de
 * admin/autenticação: é uma camada de leitura sobre dados já públicos.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getContacts, fallbackContacts, type SiteContacts } from "../data/siteConfig";
import { getMissaPresencial } from "../data/repository";
import { getMissaPresencialConfig } from "../data/missaPresencialRepository";
import { toMediaUrl, toMediaUrls } from "../utils/mediaUrl";
import { getPastoralById, getPastorais } from "../data/repository";
import { listVisiblePastorais, getPastoralDoc } from "../data/pastoraisRepository";
import { getSacramentoDoc, listVisibleSacramentos } from "../data/sacramentosRepository";
import { getBlogPosts } from "../data/repository";
import { getAllPostMeta } from "../data/postMeta";
import { getPostContent } from "../data/postContent";
import { listAllCustomPosts } from "../data/customPosts";
import { formatLegacyDate, toRelativeText } from "../utils/dateFormat";

// ---------------------------------------------------------------------------
// navigate_site — mesma lógica de routes/menu.ts
// ---------------------------------------------------------------------------

const legacyMenu = {
  logo: {
    title: "Paróquia São João Batista",
    subtitle: "Vila Guarani",
  },
  address: "Av. do Café, 688 - Vl Guarani - CEP 04311-001 - São Paulo",
  items: [
    { label: "Home", href: "/" },
    { label: "Missa Presencial", href: "/missa-presencial" },
    { label: "Acontece na Paróquia", href: "/acontece-na-paroquia" },
    { label: "Pastorais", href: "/pastorais" },
    { label: "Sacramentos", href: "/sacramentos" },
    { label: "Contato", href: "/contato" },
  ],
};

function toMenu(contacts: SiteContacts) {
  const visiblePhones = contacts.phones.filter((phone) => !phone.hidden).sort((a, b) => a.order - b.order);
  const primaryPhone = visiblePhones[0]?.number ?? "";
  return {
    logo: legacyMenu.logo,
    topBar: {
      address: legacyMenu.address,
      phone: primaryPhone,
      whatsapp: contacts.whatsapp,
    },
    items: legacyMenu.items,
    social: [
      { label: "Instagram", href: contacts.instagramUrl, icon: "instagram" },
      { label: "Facebook", href: contacts.facebookUrl, icon: "facebook" },
    ].filter((social) => social.href),
    phones: visiblePhones,
  };
}

// ---------------------------------------------------------------------------
// search_parish_news — mesma lógica de routes/posts.ts (GET /)
// ---------------------------------------------------------------------------

interface PostSummary {
  id: string;
  slug: string;
  title: string;
  dateText: string;
  dateRelative: string | null;
  dateISO: string | null;
  excerpt: string;
  summary: string | null;
  image: string | null;
}

function legacyToSummary(p: ReturnType<typeof getBlogPosts>[number], summary: string | null): PostSummary {
  const { dateText, dateRelative, dateISO } = formatLegacyDate(p.dateText);
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    dateText,
    dateRelative,
    dateISO,
    excerpt: p.contentText.slice(0, 220).trim(),
    summary,
    image: toMediaUrl(p.featuredImage?.localPath) ?? toMediaUrls(p.images.map((i) => i.localPath ?? "")).at(0) ?? null,
  };
}

async function customToSummary(
  p: Awaited<ReturnType<typeof listAllCustomPosts>>[number],
  summary: string | null
): Promise<PostSummary> {
  const content = await getPostContent(`custom-${p.id}`);
  const parsedDate = new Date(p.dateISO);
  const dateRelative = Number.isNaN(parsedDate.getTime()) ? null : toRelativeText(parsedDate);
  return {
    id: `custom-${p.id}`,
    slug: p.slug,
    title: p.title,
    dateText: p.dateText,
    dateRelative,
    dateISO: p.dateISO,
    excerpt: (content?.contentHtml ?? "").replace(/<[^>]+>/g, " ").slice(0, 220).trim(),
    summary,
    image: p.image ?? null,
  };
}

/** Lista todas as notícias/eventos públicos, igual a GET /api/posts. */
async function listAllVisiblePostSummaries(): Promise<PostSummary[]> {
  const posts = getBlogPosts();
  const customPosts = await listAllCustomPosts();
  const metaById = await getAllPostMeta();

  const visibleLegacyPosts = posts.filter((p) => !metaById[p.id]?.hidden);
  const visibleCustomPosts = customPosts.filter((p) => p.published && !metaById[`custom-${p.id}`]?.hidden);
  const legacySummaries = visibleLegacyPosts.map((p) => legacyToSummary(p, metaById[p.id]?.summary ?? null));
  const customSummaries = await Promise.all(
    visibleCustomPosts.map((p) => customToSummary(p, metaById[`custom-${p.id}`]?.summary ?? null))
  );

  return [...legacySummaries, ...customSummaries].sort((a, b) => ((a.dateISO ?? "") < (b.dateISO ?? "") ? 1 : -1));
}

function normalizeForSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * Cria e configura o servidor MCP (uma instância por conexão/transporte,
 * conforme recomendado pelo SDK para o transporte Streamable HTTP).
 */
export function createParishMcpServer(): McpServer {
  const server = new McpServer({
    name: "sjb-vila-guarani-paroquia",
    version: "1.0.0",
    title: "Paróquia São João Batista da Vila Guarani",
  });

  server.registerTool(
    "navigate_site",
    {
      title: "Navegação do site",
      description:
        "Retorna a estrutura de navegação/menu público do site da paróquia: logo, itens de menu, " +
        "endereço, telefones, WhatsApp e redes sociais.",
      inputSchema: {},
    },
    async () => {
      const contacts = (await getContacts()) ?? fallbackContacts();
      return {
        content: [{ type: "text", text: JSON.stringify(toMenu(contacts), null, 2) }],
      };
    }
  );

  server.registerTool(
    "get_mass_schedule",
    {
      title: "Horários de missa presencial",
      description:
        "Retorna os horários de missa presencial da paróquia (título, introdução e grupos de horários " +
        "por dia/local), com fallback para o conteúdo legado quando não houver configuração cadastrada.",
      inputSchema: {},
    },
    async () => {
      const missa = getMissaPresencial();
      const config = await getMissaPresencialConfig();
      const result = {
        ...config,
        body: missa.body,
        images: toMediaUrls(missa.localPaths ?? []),
      };
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.registerTool(
    "search_parish_news",
    {
      title: "Buscar notícias e eventos da paróquia",
      description:
        'Busca e lista notícias/eventos de "Acontece na Paróquia". Aceita um termo de busca opcional ' +
        "(filtra por título, resumo e trecho do conteúdo, sem diferenciar maiúsculas/minúsculas ou acentos) " +
        "e suporta paginação via limit/offset. Sem parâmetros, retorna as notícias mais recentes primeiro.",
      inputSchema: {
        query: z
          .string()
          .optional()
          .describe("Termo de busca opcional (palavra-chave) para filtrar notícias por título/resumo/trecho."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(50)
          .optional()
          .describe("Quantidade máxima de resultados a retornar (padrão 10, máximo 50)."),
        offset: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe("Quantidade de resultados a pular, para paginação (padrão 0)."),
      },
    },
    async ({ query, limit, offset }) => {
      const all = await listAllVisiblePostSummaries();

      const filtered = query
        ? all.filter((post) => {
            const haystack = normalizeForSearch(`${post.title} ${post.summary ?? ""} ${post.excerpt}`);
            return haystack.includes(normalizeForSearch(query));
          })
        : all;

      const start = offset ?? 0;
      const take = limit ?? 10;
      const page = filtered.slice(start, start + take);

      const result = {
        total: filtered.length,
        offset: start,
        limit: take,
        posts: page,
      };
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.registerTool(
    "list_pastorais",
    {
      title: "Listar pastorais",
      description:
        "Lista todas as pastorais visíveis da paróquia (id, título, subtítulo e descrição resumida). " +
        "Usa a coleção cadastrada no admin quando disponível, com fallback para os dados extraídos do site antigo.",
      inputSchema: {},
    },
    async () => {
      let pastorais: Array<{ id: string; title: string; subtitle: string | null; description: string }>;
      try {
        const fromFirestore = await listVisiblePastorais();
        if (fromFirestore.length > 0) {
          pastorais = fromFirestore.map((p) => ({
            id: p.id,
            title: p.title,
            subtitle: p.subtitle ?? null,
            description: p.summary,
          }));
        } else {
          pastorais = getPastorais().map((p) => ({
            id: p.id,
            title: p.title,
            subtitle: null,
            description: p.description,
          }));
        }
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error("[mcp] Falha ao ler pastorais do Firestore, usando fallback:", error);
        pastorais = getPastorais().map((p) => ({
          id: p.id,
          title: p.title,
          subtitle: null,
          description: p.description,
        }));
      }
      return {
        content: [{ type: "text", text: JSON.stringify(pastorais, null, 2) }],
      };
    }
  );

  server.registerTool(
    "get_pastoral",
    {
      title: "Detalhe de uma pastoral",
      description: "Retorna os detalhes de uma pastoral específica a partir do seu id.",
      inputSchema: {
        id: z.string().describe("Id da pastoral a ser consultada."),
      },
    },
    async ({ id }) => {
      try {
        const fromFirestore = await getPastoralDoc(id);
        if (fromFirestore && !fromFirestore.hidden) {
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    id: fromFirestore.id,
                    title: fromFirestore.title,
                    subtitle: fromFirestore.subtitle ?? null,
                    description: fromFirestore.summary,
                  },
                  null,
                  2
                ),
              },
            ],
          };
        }
        if (fromFirestore) {
          return { content: [{ type: "text", text: "Pastoral não encontrada." }], isError: true };
        }
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error("[mcp] Falha ao ler pastoral do Firestore, usando fallback:", error);
      }

      const pastoral = getPastoralById(id);
      if (!pastoral) {
        return { content: [{ type: "text", text: "Pastoral não encontrada." }], isError: true };
      }
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              { id: pastoral.id, title: pastoral.title, subtitle: null, description: pastoral.description },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  server.registerTool(
    "list_sacramentos",
    {
      title: "Listar sacramentos",
      description:
        "Lista todos os sacramentos visíveis da paróquia (id, nome, slug, descrição e requisitos). " +
        "Usa a coleção cadastrada no admin quando disponível, com fallback para o conteúdo institucional estático.",
      inputSchema: {},
    },
    async () => {
      let sacramentos: unknown[];
      try {
        const fromFirestore = await listVisibleSacramentos();
        sacramentos =
          fromFirestore.length > 0
            ? fromFirestore.map((s) => ({
                id: s.id,
                nome: s.nome,
                slug: s.slug,
                descricao: s.descricao,
                requisitos: s.requisitos,
              }))
            : staticSacramentosFallback();
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error("[mcp] Falha ao ler sacramentos do Firestore, usando fallback:", error);
        sacramentos = staticSacramentosFallback();
      }
      return {
        content: [{ type: "text", text: JSON.stringify(sacramentos, null, 2) }],
      };
    }
  );

  server.registerTool(
    "get_sacramento",
    {
      title: "Detalhe de um sacramento",
      description: "Retorna os detalhes de um sacramento específico (descrição e requisitos) a partir do seu id.",
      inputSchema: {
        id: z.string().describe("Id do sacramento a ser consultado (ex.: batismo, crisma, matrimonio)."),
      },
    },
    async ({ id }) => {
      try {
        const fromFirestore = await getSacramentoDoc(id);
        if (fromFirestore && !fromFirestore.hidden) {
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    id: fromFirestore.id,
                    nome: fromFirestore.nome,
                    slug: fromFirestore.slug,
                    descricao: fromFirestore.descricao,
                    requisitos: fromFirestore.requisitos,
                  },
                  null,
                  2
                ),
              },
            ],
          };
        }
        if (fromFirestore) {
          return { content: [{ type: "text", text: "Sacramento não encontrado." }], isError: true };
        }
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error("[mcp] Falha ao ler sacramento do Firestore, usando fallback:", error);
      }

      const fallback = staticSacramentosFallback().find((s) => s.id === id);
      if (!fallback) {
        return { content: [{ type: "text", text: "Sacramento não encontrado." }], isError: true };
      }
      return {
        content: [{ type: "text", text: JSON.stringify(fallback, null, 2) }],
      };
    }
  );

  return server;
}

/**
 * Mesmo conteúdo estático de fallback usado em routes/sacramentos.ts
 * (STATIC_FALLBACK), repetido aqui porque não é exportado por aquele
 * módulo. Mantém o texto idêntico ao da rota pública.
 */
function staticSacramentosFallback() {
  return [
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
}
