"use client";

import { useCallback, useRef } from "react";

/**
 * Hook do carrossel de fotos: controla o scroll horizontal por botões de
 * navegação, sem nenhuma lógica de apresentação.
 */
export function usePhotoCarousel() {
  const trackRef = useRef<HTMLDivElement | null>(null);

  const scrollByAmount = useCallback((amount: number) => {
    trackRef.current?.scrollBy({ left: amount, behavior: "smooth" });
  }, []);

  const scrollNext = useCallback(() => scrollByAmount(320), [scrollByAmount]);
  const scrollPrev = useCallback(() => scrollByAmount(-320), [scrollByAmount]);

  return { trackRef, scrollNext, scrollPrev };
}
