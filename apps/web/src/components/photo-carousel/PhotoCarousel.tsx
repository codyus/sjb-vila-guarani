"use client";

import { useState } from "react";
import Image from "next/image";
import styles from "./photo-carousel.module.css";
import { usePhotoCarousel } from "./usePhotoCarousel";

interface PhotoCarouselProps {
  title?: string;
  eventDates?: string[];
  images: string[];
}

export default function PhotoCarousel({ title, eventDates, images }: PhotoCarouselProps) {
  const { trackRef, scrollNext, scrollPrev, canScroll } = usePhotoCarousel(images.length);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  if (images.length === 0) {
    return null;
  }

  const closeLightbox = () => setLightboxIndex(null);
  const showPrevInLightbox = () =>
    setLightboxIndex((current) => (current === null ? null : (current - 1 + images.length) % images.length));
  const showNextInLightbox = () =>
    setLightboxIndex((current) => (current === null ? null : (current + 1) % images.length));

  return (
    <section className={styles.section}>
      {title && <h2 className={styles.title}>{title}</h2>}
      {eventDates && eventDates.length > 0 && (
        <p className={styles.eventDates}>{eventDates.join(" · ")}</p>
      )}
      <div className={styles.carouselRow}>
        {canScroll && (
          <button
            type="button"
            className={styles.navButton}
            onClick={scrollPrev}
            aria-label="Fotos anteriores"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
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
        )}
        <div
          className={`${styles.track} ${canScroll ? "" : styles.trackCentered}`}
          ref={trackRef}
        >
          {images.map((image, index) => (
            <button
              type="button"
              className={styles.item}
              key={image}
              onClick={() => setLightboxIndex(index)}
              aria-label={`Ampliar foto ${index + 1} da paróquia`}
            >
              <Image
                src={image}
                alt={`Foto da paróquia ${index + 1}`}
                fill
                loading="lazy"
                sizes="(max-width: 600px) 220px, 340px"
              />
              <span className={styles.zoomHint} aria-hidden="true">
                <svg viewBox="0 0 24 24" width="18" height="18">
                  <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
                  <line x1="16.5" y1="16.5" x2="21" y2="21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </span>
            </button>
          ))}
        </div>
        {canScroll && (
          <button
            type="button"
            className={styles.navButton}
            onClick={scrollNext}
            aria-label="Próximas fotos"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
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
        )}
      </div>

      {lightboxIndex !== null && (
        <div
          className={styles.lightboxOverlay}
          role="dialog"
          aria-modal="true"
          aria-label="Foto ampliada"
          onClick={closeLightbox}
        >
          <button
            type="button"
            className={styles.lightboxClose}
            onClick={closeLightbox}
            aria-label="Fechar"
          >
            ×
          </button>
          <button
            type="button"
            className={`${styles.lightboxNav} ${styles.lightboxNavPrev}`}
            onClick={(event) => {
              event.stopPropagation();
              showPrevInLightbox();
            }}
            aria-label="Foto anterior"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M15 4l-8 8 8 8" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <div className={styles.lightboxImageWrap} onClick={(event) => event.stopPropagation()}>
            <Image
              src={images[lightboxIndex]}
              alt={`Foto ampliada ${lightboxIndex + 1} da paróquia`}
              fill
              sizes="90vw"
              className={styles.lightboxImage}
            />
          </div>
          <button
            type="button"
            className={`${styles.lightboxNav} ${styles.lightboxNavNext}`}
            onClick={(event) => {
              event.stopPropagation();
              showNextInLightbox();
            }}
            aria-label="Próxima foto"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M9 4l8 8-8 8" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      )}
    </section>
  );
}
