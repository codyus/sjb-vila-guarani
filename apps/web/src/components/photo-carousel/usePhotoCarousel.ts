"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Hook do carrossel de fotos: controla o scroll horizontal por botões de
 * navegação e detecta se o conteúdo realmente excede a largura visível
 * (canScroll) para só então exibir as setas e permitir overflow — caso
 * contrário o carrossel fica centralizado sem navegação (ex.: só 2-3
 * fotos cabendo inteiras na largura disponível).
 */
export function usePhotoCarousel(itemCount: number) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canScroll, setCanScroll] = useState(false);

  const checkOverflow = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    // Tolerância de 1px para evitar flicker por arredondamento de subpixel.
    setCanScroll(el.scrollWidth > el.clientWidth + 1);
  }, []);

  useEffect(() => {
    checkOverflow();

    const el = trackRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(checkOverflow);
    observer.observe(el);
    window.addEventListener("resize", checkOverflow);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", checkOverflow);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkOverflow, itemCount]);

  const scrollByAmount = useCallback((amount: number) => {
    trackRef.current?.scrollBy({ left: amount, behavior: "smooth" });
  }, []);

  const scrollNext = useCallback(() => scrollByAmount(320), [scrollByAmount]);
  const scrollPrev = useCallback(() => scrollByAmount(-320), [scrollByAmount]);

  return { trackRef, scrollNext, scrollPrev, canScroll };
}
