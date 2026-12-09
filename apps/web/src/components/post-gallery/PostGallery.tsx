import type { ReactNode } from "react";
import { PostGalleryProvider } from "./post-gallery-context";

interface PostGalleryProps {
  images: string[];
  children: ReactNode;
}

/**
 * Container da galeria de um post de "Acontece na Paróquia". Não renderiza
 * nenhum markup visual próprio: apenas disponibiliza o estado compartilhado
 * (ver post-gallery-context.tsx) para o hero full-bleed (<PostHero>), a
 * galeria secundária (<PostPhotoGrid>) e o lightbox (<Lightbox>), que podem
 * ficar em pontos diferentes da árvore — ex.: separados pelo primeiro
 * parágrafo do conteúdo, conforme o padrão aprovado na issue #40.
 */
export default function PostGallery({ images, children }: PostGalleryProps) {
  return <PostGalleryProvider images={images}>{children}</PostGalleryProvider>;
}
