"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

interface PostGalleryContextValue {
  images: string[];
  activeIndex: number;
  lightboxOpen: boolean;
  openLightbox: (index: number) => void;
  closeLightbox: () => void;
  goTo: (index: number) => void;
}

const PostGalleryContext = createContext<PostGalleryContextValue | null>(null);

interface PostGalleryProviderProps {
  images: string[];
  children: ReactNode;
}

/**
 * Estado compartilhado da galeria de um post (hero + galeria secundária +
 * lightbox). Existe porque o hero (primeira foto) e a galeria secundária
 * (fotos remanescentes) ficam em pontos diferentes do DOM — separados pelo
 * primeiro parágrafo do conteúdo — mas precisam abrir o MESMO lightbox,
 * navegando pelo conjunto completo de fotos do post.
 */
export function PostGalleryProvider({ images, children }: PostGalleryProviderProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const value = useMemo<PostGalleryContextValue>(
    () => ({
      images,
      activeIndex,
      lightboxOpen,
      openLightbox: (index: number) => {
        setActiveIndex((index + images.length) % images.length);
        setLightboxOpen(true);
      },
      closeLightbox: () => setLightboxOpen(false),
      goTo: (index: number) => setActiveIndex((index + images.length) % images.length),
    }),
    [images, activeIndex, lightboxOpen],
  );

  return <PostGalleryContext.Provider value={value}>{children}</PostGalleryContext.Provider>;
}

export function usePostGallery(): PostGalleryContextValue {
  const context = useContext(PostGalleryContext);
  if (!context) {
    throw new Error("usePostGallery deve ser usado dentro de <PostGalleryProvider>");
  }
  return context;
}
