"use client";

import { useMemo, useState } from "react";
import PostCard from "@/components/post-card/PostCard";
import PageHero from "@/components/page-hero/PageHero";
import styles from "./acontece-na-paroquia.module.css";
import type { PostSummary } from "@/lib/types";
import { normalizeSearchText } from "@/lib/normalizeSearchText";

interface AconteceNaParoquiaListProps {
  posts: PostSummary[];
}

const PAGE_SIZE = 21; // múltiplo de 3 — cards aparecem em linhas de 3 no desktop

/**
 * Client component: busca textual + paginação "carregar mais". A lista
 * completa já vem do servidor (getPosts), filtragem e exibição
 * incremental acontecem no navegador — evita que o rodapé fique
 * inalcançável com as ~160 notícias carregadas de uma vez.
 */
export default function AconteceNaParoquiaList({ posts }: AconteceNaParoquiaListProps) {
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const filtered = useMemo(() => {
    const term = normalizeSearchText(search.trim());
    if (!term) return posts;
    return posts.filter(
      (post) =>
        normalizeSearchText(post.title).includes(term) ||
        normalizeSearchText(post.excerpt).includes(term)
    );
  }, [posts, search]);

  const visiblePosts = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  return (
    <>
      <PageHero
        imageUrl="/images/acontece-paroquia-hero.jpg"
        imageAlt="Interior da Paróquia São João Batista da Vila Guarani com o altar e a cruz em destaque"
        imagePosition="cross"
        title="Acontece na Paróquia"
      >
        <div className={styles.heroSearch}>
          <input
            type="search"
            placeholder="Buscar notícia..."
            className={styles.searchInput}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            aria-label="Buscar notícia"
          />
        </div>
      </PageHero>

      <div className={styles.listWrapper}>
        {filtered.length === 0 ? (
          <p className={styles.empty}>Nenhuma notícia encontrada.</p>
        ) : (
          <>
            <div className={styles.grid}>
              {visiblePosts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </div>
            {hasMore && (
              <div className={styles.loadMoreRow}>
                <button
                  type="button"
                  className={styles.loadMoreButton}
                  onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                >
                  Carregar mais notícias
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
