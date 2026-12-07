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
  const { activeIndex, next, prev, goTo } = useBannerSlider(slides.length);

  if (slides.length === 0) {
    return null;
  }

  return (
    <div className={styles.wrapper}>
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
        ‹
      </button>
      <button
        type="button"
        className={`${styles.arrow} ${styles.arrowNext}`}
        onClick={next}
        aria-label="Próximo banner"
      >
        ›
      </button>

      <div className={styles.dots}>
        {slides.map((banner, index) => (
          <button
            key={banner.id}
            type="button"
            className={`${styles.dot} ${index === activeIndex ? styles.dotActive : ""}`}
            aria-label={`Ir para o banner ${index + 1}`}
            onClick={() => goTo(index)}
          />
        ))}
      </div>
    </div>
  );
}
