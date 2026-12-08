"use client";

import { useCallback, useRef } from "react";

/**
 * Hook do carrossel de fotos: controla o scroll horizontal por botões
 * de navegação. O carrossel é sempre lateral (nunca "abre" em grid) —
 * os botões de navegação ficam sempre visíveis, mesmo quando o
 * conteúdo não excede a largura visível (nesse caso simplesmente não
 * têm efeito).
 */
export function usePhotoCarousel(_itemCount: number) {
  const trackRef = useRef<HTMLDivElement | null>(null);

  const scrollByAmount = useCallback((amount: number) => {
    trackRef.current?.scrollBy({ left: amount, behavior: "smooth" });
  }, []);

  const scrollNext = useCallback(() => scrollByAmount(320), [scrollByAmount]);
  const scrollPrev = useCallback(() => scrollByAmount(-320), [scrollByAmount]);

  return { trackRef, scrollNext, scrollPrev };
}
