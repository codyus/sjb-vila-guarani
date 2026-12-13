import PageSkeleton from "@/components/page-skeleton/PageSkeleton";

/**
 * Loading UI automático do Next.js (App Router): o Next envolve
 * page.tsx deste segmento num <Suspense> com este fallback, exibido
 * tanto em navegação direta quanto em navegação client-side via
 * <Link> (ex.: clicar num card em /acontece-na-paroquia). Sem isso, a
 * tela ficava "parada" (sem feedback nenhum) enquanto o fetch
 * server-side de getMenu()/getPostBySlug() demorava, parecendo que o
 * clique não tinha funcionado.
 */
export default function Loading() {
  return <PageSkeleton />;
}
