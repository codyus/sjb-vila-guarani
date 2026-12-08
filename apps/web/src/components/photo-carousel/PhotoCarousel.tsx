"use client";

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

  if (images.length === 0) {
    return null;
  }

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
            ‹
          </button>
        )}
        <div
          className={`${styles.track} ${canScroll ? "" : styles.trackCentered}`}
          ref={trackRef}
        >
          {images.map((image, index) => (
            <div className={styles.item} key={image}>
              <Image
                src={image}
                alt={`Foto da paróquia ${index + 1}`}
                fill
                sizes="260px"
              />
            </div>
          ))}
        </div>
        {canScroll && (
          <button
            type="button"
            className={styles.navButton}
            onClick={scrollNext}
            aria-label="Próximas fotos"
          >
            ›
          </button>
        )}
      </div>
    </section>
  );
}
