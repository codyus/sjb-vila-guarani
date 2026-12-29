import Link from "next/link";
import styles from "./post-card.module.css";
import type { PostSummary } from "@/lib/types";

interface PostCardProps {
  post: PostSummary;
}

export default function PostCard({ post }: PostCardProps) {
  return (
    <Link href={`/acontece-na-paroquia/${post.slug}`} className={styles.card} prefetch={false}>
      <div className={styles.imageWrapper}>
        {post.image ? (
          // Imagens vêm da API própria (mídia já baixada localmente), nunca
          // do domínio antigo. Usamos <img> simples porque o domínio do
          // back-end muda por ambiente (Cloud Run) e não compensa
          // configurar next/image remotePatterns por enquanto.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.image} alt={post.title} loading="lazy" />
        ) : (
          <div className={styles.imagePlaceholder} aria-hidden="true" />
        )}
      </div>
      <div className={styles.body}>
        <span className={styles.date}>
          {post.dateText}
          {post.dateRelative && <> · {post.dateRelative}</>}
        </span>
        <h2 className={styles.title}>{post.title}</h2>
        <p className={styles.excerpt}>{post.summary ?? post.excerpt}</p>
      </div>
    </Link>
  );
}
