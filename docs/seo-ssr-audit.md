# Auditoria de SSR — páginas de conteúdo principal (issue #116)

Objetivo: confirmar que o conteúdo central das páginas mais importantes para
SEO/GEO é renderizado no servidor (HTML já populado na resposta inicial),
não apenas montado client-side via `useEffect`/fetch no browser.

## Páginas auditadas

| Página | Componente de página | Busca os dados | Resultado |
|---|---|---|---|
| `/` (Home) | `app/HomeView.tsx` | `getHome`, `getMenu`, `getMissaPresencial` — chamadas dentro de um **Server Component async**, sem `"use client"` | ✅ Conteúdo (horário de missas, padres, intro) já vem no HTML inicial |
| `/missa-presencial` | `app/missa-presencial/MissaPresencialView.tsx` | `getHome`, `getMenu`, `getMissaPresencial` em Server Component async | ✅ Horários completos renderizados no servidor |
| `/sacramentos` | `app/sacramentos/SacramentosView.tsx` | `getMenu`, `getSacramentos` em Server Component async (com fallback estático embutido no próprio servidor se a API falhar) | ✅ Descrição dos 5 sacramentos renderizada no servidor |
| `/pastorais` | `app/pastorais/PastoraisView.tsx` → `PastoraisLayout.tsx` | `getMenu`, `getPastorais` em Server Component async; a lista já vem pronta via `props` para o `PastoraisLayout` (que é `"use client"` só para busca/scroll/filtro, não para buscar os dados) | ✅ Lista de pastorais está no HTML inicial; JS no cliente só adiciona interatividade de busca/filtro |
| `/contato` | `app/contato/ContatoView.tsx` → `ContactInfo.tsx` | `getMenu` em Server Component async; `ContactInfo` é Server Component puro | ✅ Endereço, telefone, WhatsApp e redes sociais no HTML inicial |

## Conclusão

Nenhuma das páginas de conteúdo principal depende de client-side rendering
para o conteúdo central: todas usam Server Components `async` do App Router
que buscam os dados da API própria (`@/lib/api`) durante a renderização no
servidor, antes do primeiro byte ser enviado (`export const dynamic =
"force-dynamic"` em cada `page.tsx`, sem `<Suspense>` — ver comentário em
`app/pastorais/page.tsx` sobre por que isso é proposital: permite que
erros/`notFound()` decidam o status HTTP antes da resposta começar).

Os únicos componentes `"use client"` encontrados nessas páginas
(`PastoraisLayout`, `SacramentosCtaLinks`) recebem os dados já prontos via
props do Server Component pai e os usam apenas para interatividade (busca,
tracking de clique), não para buscar o conteúdo principal. Portanto, **não
foi necessário corrigir nenhuma página** — a arquitetura já atende ao
requisito de SSR/SSG para crawlers tradicionais e de IA generativa.

## Itens implementados nesta issue

- `GET /llms.txt`: nova rota estática (`apps/web/src/app/llms.txt/route.ts`),
  seguindo o mesmo padrão de `robots.ts`/`sitemap.ts` (arquivo de rota do App
  Router gerando conteúdo estático, usando `canonicalUrl()` de `@/lib/seo`
  para os links absolutos). Conteúdo: resumo do site, lista das páginas-chave
  com link absoluto, e contato (endereço e telefone reais).
