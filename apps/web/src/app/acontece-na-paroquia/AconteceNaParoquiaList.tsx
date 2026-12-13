"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import PostCard from "@/components/post-card/PostCard";
import PageHero from "@/components/page-hero/PageHero";
import styles from "./acontece-na-paroquia.module.css";
import type { PostSummary } from "@/lib/types";
import { normalizeSearchText } from "@/lib/normalizeSearchText";
import { siteName } from "@/lib/seo";

interface AconteceNaParoquiaListProps {
  posts: PostSummary[];
}

const PAGE_SIZE = 21; // múltiplo de 3 — cards aparecem em linhas de 3 no desktop
const SEARCH_QUERY_PARAM = "q";
const DEFAULT_TITLE = `Acontece na Paróquia | ${siteName}`;

/**
 * Client component: busca textual + paginação "carregar mais". A lista
 * completa já vem do servidor (getPosts), filtragem e exibição
 * incremental acontecem no navegador — evita que o rodapé fique
 * inalcançável com as ~160 notícias carregadas de uma vez.
 *
 * O termo de busca também é refletido na URL (?q=termo) e no <title>
 * da página ("Busca por {termo} em Acontece na Paróquia | {site}"),
 * via History API / document.title diretamente — sem useSearchParams/
 * useRouter — para não exigir um <Suspense> nesta página (ver
 * comentário em app/acontece-na-paroquia/page.tsx).
 */
export default function AconteceNaParoquiaList({ posts }: AconteceNaParoquiaListProps) {
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const didInitFromUrlRef = useRef(false);

  // Lê o termo inicial da URL (?q=termo) ao montar, para permitir links
  // compartilháveis/retorno do navegador com a busca já aplicada.
  useEffect(() => {
    const term = new URLSearchParams(window.location.search).get(SEARCH_QUERY_PARAM);
    if (term) setSearch(term);
    didInitFromUrlRef.current = true;
  }, []);

  // Mantém a URL e o <title> sincronizados com o termo de busca atual.
  useEffect(() => {
    if (!didInitFromUrlRef.current) return; // evita sobrescrever a URL antes de lê-la

    const term = search.trim();
    const url = new URL(window.location.href);
    if (term) {
      url.searchParams.set(SEARCH_QUERY_PARAM, term);
    } else {
      url.searchParams.delete(SEARCH_QUERY_PARAM);
    }
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);

    document.title = term ? `Busca por ${term} em Acontece na Paróquia | ${siteName}` : DEFAULT_TITLE;
  }, [search]);

  const term = search.trim();

  const filtered = useMemo(() => {
    const normalizedTerm = normalizeSearchText(term);
    if (!normalizedTerm) return posts;
    return posts.filter(
      (post) =>
        normalizeSearchText(post.title).includes(normalizedTerm) ||
        normalizeSearchText(post.excerpt).includes(normalizedTerm)
    );
  }, [posts, term]);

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
        {term && <p className={styles.searchResultsLabel}>Resultados de busca por {term}</p>}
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
