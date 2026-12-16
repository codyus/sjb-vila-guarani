"use client";

import { useState } from "react";
import Image from "next/image";
import type { Banner } from "@/lib/types";
import styles from "./banner-slider.module.css";
import { useBannerSlider } from "./useBannerSlider";

interface BannerSliderProps {
  banners: Banner[];
}

export default function BannerSlider({ banners }: BannerSliderProps) {
  const slides = banners.filter((banner) => Boolean(banner.image));
  const { activeIndex, next, prev, goTo, intervalMs } = useBannerSlider(slides.length);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  if (slides.length === 0) {
    return null;
  }

  const activeSlide = slides[activeIndex];

  return (
    <div className={styles.wrapper}>
      <div className={styles.stage}>
        {slides.map((banner, index) => (
          <div
            key={banner.id}
            className={`${styles.slide} ${index === activeIndex ? styles.slideActive : ""}`}
          >
            <Image
              src={banner.image as string}
              alt={`Banner da paróquia ${banner.order}`}
              fill
              // Só o 1º banner pode ser LCP (primeiro slide visível no
              // load); os demais carregam lazy, sem prioridade. Removido
              // `unoptimized`: o Next agora otimiza/redimensiona e converte
              // para WebP on-the-fly via remotePatterns (ver next.config.js),
              // em vez de servir o JPEG cru de até ~400 KiB do GCS.
              priority={index === 0}
              loading={index === 0 ? undefined : "lazy"}
              quality={75}
              sizes="100vw"
            />
          </div>
        ))}

        <button
          type="button"
          className={styles.zoomButton}
          onClick={() => setLightboxOpen(true)}
          aria-label="Ampliar banner em destaque"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
            <line x1="16.5" y1="16.5" x2="21" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>

        <button
          type="button"
          className={`${styles.arrow} ${styles.arrowPrev}`}
          onClick={prev}
          aria-label="Banner anterior"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path
              d="M15 4l-8 8 8 8"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <button
          type="button"
          className={`${styles.arrow} ${styles.arrowNext}`}
          onClick={next}
          aria-label="Próximo banner"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path
              d="M9 4l8 8-8 8"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      {/* Indicadores fora da imagem, como barras com timer visível: cada
          barra preenche ao longo do tempo de exibição do slide (10s) e
          reinicia a cada troca, manual ou automática. */}
      <div className={styles.bars} role="tablist" aria-label="Selecionar banner">
        {slides.map((banner, index) => (
          <button
            key={banner.id}
            type="button"
            role="tab"
            aria-selected={index === activeIndex}
            className={`${styles.bar} ${index === activeIndex ? styles.barActive : ""}`}
            aria-label={`Ir para o banner ${index + 1}`}
            onClick={() => goTo(index)}
          >
            {index === activeIndex && (
              <span
                key={activeIndex}
                className={styles.barFill}
                style={{ animationDuration: `${intervalMs}ms` }}
              />
            )}
          </button>
        ))}
      </div>

      {lightboxOpen && (
        <div
          className={styles.lightboxOverlay}
          role="dialog"
          aria-modal="true"
          aria-label="Banner ampliado"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            className={styles.lightboxClose}
            onClick={() => setLightboxOpen(false)}
            aria-label="Fechar"
          >
            ×
          </button>
          <button
            type="button"
            className={`${styles.lightboxNav} ${styles.lightboxNavPrev}`}
            onClick={(event) => {
              event.stopPropagation();
              prev();
            }}
            aria-label="Banner anterior"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M15 4l-8 8 8 8" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <div className={styles.lightboxImageWrap} onClick={(event) => event.stopPropagation()}>
            <Image
              src={activeSlide.image as string}
              alt={`Banner da paróquia ${activeSlide.order} ampliado`}
              fill
              quality={80}
              sizes="90vw"
              className={styles.lightboxImage}
            />
          </div>
          <button
            type="button"
            className={`${styles.lightboxNav} ${styles.lightboxNavNext}`}
            onClick={(event) => {
              event.stopPropagation();
              next();
            }}
            aria-label="Próximo banner"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M9 4l8 8-8 8" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
