"use client";

import { useMemo, useState } from "react";
import type { AdminPost } from "./adminPosts";
import type { NewsFilterValues } from "./NewsFilters";

function dateKey(dateISO: string | null): string | null {
  if (!dateISO) return null;
  const parsed = new Date(dateISO);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

export function useFilteredNews(posts: AdminPost[], excludedId?: string) {
  const [filters, setFilters] = useState<NewsFilterValues>({
    query: "",
    fromDate: "",
    toDate: "",
    status: "all",
    publishStatus: "all",
  });

  const filteredPosts = useMemo(() => {
    const normalizedQuery = filters.query.trim().toLocaleLowerCase("pt-BR");
    return posts
      .filter((post) => !post.deletedAtMs) // lixeira nunca aparece na lista principal
      .filter((post) => {
        if (post.id === excludedId) return false;
        if (normalizedQuery && !post.title.toLocaleLowerCase("pt-BR").includes(normalizedQuery)) return false;
        if (filters.status === "visible" && post.hidden) return false;
        if (filters.status === "hidden" && !post.hidden) return false;
        if (filters.publishStatus === "published" && !post.published) return false;
        if (filters.publishStatus === "draft" && post.published) return false;

        const publishedOn = dateKey(post.dateISO);
        if (filters.fromDate && (!publishedOn || publishedOn < filters.fromDate)) return false;
        if (filters.toDate && (!publishedOn || publishedOn > filters.toDate)) return false;
        return true;
      });
  }, [excludedId, filters, posts]);

  return { filters, filteredPosts, setFilters };
}
