"use client";

import { useCallback, useRef } from "react";

/**
 * Hook do carrossel de fotos: controla o scroll horizontal por botões
 * de navegação. O carrossel é sempre lateral (nunca "abre" em grid).
 *
 * O deslocamento por clique é calculado dinamicamente (largura do
 * primeiro item + gap) em vez de um valor fixo em pixels: a faixa usa
 * scroll-snap-align, e um valor fixo que não bate exatamente com um
 * ponto de snap faz o navegador corrigir a posição no meio da
 * animação suave, travando a transição visualmente (principal causa
 * do bug no mobile). Scrollar exatamente a largura de um item sempre
 * aterrissa em cima do próximo ponto de snap.
 */
export function usePhotoCarousel(_itemCount: number) {
  const trackRef = useRef<HTMLDivElement | null>(null);

  const scrollByItem = useCallback((direction: 1 | -1) => {
    const track = trackRef.current;
    const firstItem = track?.firstElementChild as HTMLElement | null;
    if (!track || !firstItem) return;

    const gap = parseFloat(window.getComputedStyle(track).columnGap || "0") || 0;
    const amount = (firstItem.getBoundingClientRect().width + gap) * direction;
    track.scrollBy({ left: amount, behavior: "smooth" });
  }, []);

  const scrollNext = useCallback(() => scrollByItem(1), [scrollByItem]);
  const scrollPrev = useCallback(() => scrollByItem(-1), [scrollByItem]);

  return { trackRef, scrollNext, scrollPrev };
}
