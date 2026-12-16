import { canonicalUrl, siteName } from "@/lib/seo";

/**
 * /llms.txt — convenção emergente (https://llmstxt.org) para ajudar LLMs e
 * motores de busca generativos (ChatGPT, Perplexity, Gemini, etc. — "GEO",
 * Generative Engine Optimization) a entender rapidamente do que trata o
 * site e onde encontrar cada tipo de informação, sem precisar rastrear e
 * renderizar todas as páginas.
 *
 * Segue o mesmo padrão de robots.ts/sitemap.ts: um arquivo de rota do App
 * Router que gera conteúdo estático (texto/markdown) servido na raiz do
 * site, em vez de um arquivo físico em /public (assim os links usam sempre
 * o domínio canônico correto, inclusive em preview/staging).
 */
export const dynamic = "force-static";

function buildLlmsTxt(): string {
  const lines = [
    `# ${siteName}`,
    "",
    "> Site oficial da Paróquia São João Batista da Vila Guarani, da Arquidiocese de São Paulo " +
      "(Região Episcopal Ipiranga, Setor Imigrantes). Traz horários de missa, informações sobre " +
      "sacramentos, pastorais e movimentos da comunidade, notícias (\"Acontece na Paróquia\") e " +
      "contato.",
    "",
    "## Páginas principais",
    "",
    `- [Início](${canonicalUrl("/")}): apresentação da paróquia, horário de missas e padres responsáveis.`,
    `- [Missa Presencial](${canonicalUrl("/missa-presencial")}): horários completos das missas de segunda a domingo e da Adoração ao Santíssimo.`,
    `- [Sacramentos](${canonicalUrl("/sacramentos")}): Batismo, Primeira Eucaristia, Crisma, Matrimônio e Confissão — o que é cada sacramento, requisitos e como se inscrever.`,
    `- [Pastorais](${canonicalUrl("/pastorais")}): lista das pastorais e movimentos da comunidade (Ação Social, Catequese, Pastoral do Batismo, Pastoral da Criança, Legião de Maria, RCC, Bazar Solidário, entre outras).`,
    `- [Acontece na Paróquia](${canonicalUrl("/acontece-na-paroquia")}): notícias e eventos da comunidade.`,
    `- [Bazar Solidário](${canonicalUrl("/bazar-solidario")}): página do projeto social de bazar da paróquia.`,
    `- [Contato](${canonicalUrl("/contato")}): endereço, telefone, WhatsApp e redes sociais.`,
    "",
    "## Contato",
    "",
    "- Endereço: Av. do Café, 688 - Vila Guarani - São Paulo/SP",
    "- Telefone: (11) 2275-4651",
    "",
    "## Observações",
    "",
    "- Conteúdo institucional (horários, sacramentos, pastorais, contato) é gerenciado por um painel " +
      "administrativo próprio e pode ser atualizado a qualquer momento; consulte sempre as páginas " +
      "acima para os dados mais recentes.",
    `- Mapa do site: ${canonicalUrl("/sitemap.xml")}`,
    "",
  ];

  return lines.join("\n");
}

export async function GET() {
  return new Response(buildLlmsTxt(), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
    },
  });
}
