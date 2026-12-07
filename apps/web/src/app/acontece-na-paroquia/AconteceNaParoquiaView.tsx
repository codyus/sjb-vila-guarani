import { getMenu, getPosts } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import PostCard from "@/components/post-card/PostCard";
import styles from "./acontece-na-paroquia.module.css";

/**
 * Componente de servidor que busca a lista de notícias ("Acontece na
 * Paróquia") na API própria. Isolado para poder ficar em <Suspense> com
 * skeleton visível em app/acontece-na-paroquia/page.tsx.
 */
export default async function AconteceNaParoquiaView() {
  const [menu, posts] = await Promise.all([getMenu(), getPosts()]);

  return (
    <>
      <SiteHeader menu={menu} />
      <main>
        <h1 className={styles.pageTitle}>Acontece na Paróquia</h1>
        {posts.length === 0 ? (
          <p className={styles.empty}>Nenhuma notícia disponível no momento.</p>
        ) : (
          <div className={styles.grid}>
            {posts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        )}
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
