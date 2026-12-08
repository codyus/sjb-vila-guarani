"use client";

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

  if (slides.length === 0) {
    return null;
  }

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
              priority={index === 0}
              sizes="100vw"
            />
          </div>
        ))}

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
    </div>
  );
}
