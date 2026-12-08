import PostCard from "@/components/post-card/PostCard";
import styles from "./related-posts.module.css";
import type { PostSummary } from "@/lib/types";

interface RelatedPostsProps {
  posts: PostSummary[];
}

/**
 * Seção "Notícias relacionadas" exibida após o conteúdo de uma
 * notícia. Os itens vêm já resolvidos pela API: ou são as notícias
 * relacionadas escolhidas no admin, ou (quando nenhuma foi escolhida)
 * 2 itens aleatórios como indicação.
 */
export default function RelatedPosts({ posts }: RelatedPostsProps) {
  if (posts.length === 0) {
    return null;
  }

  return (
    <section className={styles.section}>
      <h2 className={styles.title}>Notícias relacionadas</h2>
      <div className={styles.grid}>
        {posts.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
      </div>
    </section>
  );
}
