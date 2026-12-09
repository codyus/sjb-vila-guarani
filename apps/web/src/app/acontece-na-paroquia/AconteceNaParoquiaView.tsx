import { getMenu, getPosts } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import AconteceNaParoquiaList from "./AconteceNaParoquiaList";

/**
 * Componente de servidor que busca a lista de notícias ("Acontece na
 * Paróquia") na API própria. Isolado para poder ficar em <Suspense> com
 * skeleton visível em app/acontece-na-paroquia/page.tsx. Busca textual e
 * paginação ficam em AconteceNaParoquiaList (client component).
 */
export default async function AconteceNaParoquiaView() {
  const [menu, posts] = await Promise.all([getMenu(), getPosts()]);

  return (
    <>
      <SiteHeader menu={menu} />
      <main>
        <AconteceNaParoquiaList posts={posts} />
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
