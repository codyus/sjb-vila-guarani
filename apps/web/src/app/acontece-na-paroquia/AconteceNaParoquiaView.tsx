import { getMenu, getPosts } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import AconteceNaParoquiaList from "./AconteceNaParoquiaList";
import styles from "./acontece-na-paroquia.module.css";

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
        <h1 className={styles.pageTitle}>Acontece na Paróquia</h1>
        <div className={styles.listWrapper}>
          <AconteceNaParoquiaList posts={posts} />
        </div>
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
