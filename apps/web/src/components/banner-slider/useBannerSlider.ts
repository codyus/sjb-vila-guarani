"use client";

/**
 * Hook do slider de banners: controla o índice ativo e o autoplay.
 * Toda a lógica de temporização/estado fica aqui, fora do JSX.
 */
import { useCallback, useEffect, useState } from "react";

export function useBannerSlider(totalSlides: number, intervalMs = 10000) {
  const [activeIndex, setActiveIndex] = useState(0);

  const goTo = useCallback(
    (index: number) => {
      if (totalSlides === 0) return;
      setActiveIndex(((index % totalSlides) + totalSlides) % totalSlides);
    },
    [totalSlides]
  );

  const next = useCallback(() => goTo(activeIndex + 1), [activeIndex, goTo]);
  const prev = useCallback(() => goTo(activeIndex - 1), [activeIndex, goTo]);

  useEffect(() => {
    if (totalSlides <= 1) return;
    const timer = setInterval(next, intervalMs);
    return () => clearInterval(timer);
    // Reinicia a contagem (e a animação visual da barra) sempre que o
    // slide ativo muda, seja por autoplay ou por navegação manual.
  }, [next, intervalMs, totalSlides, activeIndex]);

  return { activeIndex, next, prev, goTo, intervalMs };
}
