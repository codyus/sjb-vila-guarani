"use client";

import { useEffect } from "react";
import Image from "next/image";
import { usePostGallery } from "./post-gallery-context";
import styles from "./lightbox.module.css";

/**
 * Lightbox em tela cheia para ampliar qualquer foto do post (acessível a
 * partir do hero ou da galeria secundária). Extraído do antigo
 * <PostGallery> para poder ser reaproveitado pelos dois pontos de entrada.
 */
export default function Lightbox() {
  const { images, activeIndex, lightboxOpen, closeLightbox, goTo } = usePostGallery();

  useEffect(() => {
    if (!lightboxOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeLightbox();
        return;
      }

      if (images.length <= 1) {
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goTo(activeIndex - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goTo(activeIndex + 1);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [lightboxOpen, images.length, activeIndex, closeLightbox, goTo]);

  if (!lightboxOpen || images.length === 0) {
    return null;
  }

  return (
    <div className={styles.lightbox} role="dialog" aria-modal="true" onClick={closeLightbox}>
      <button type="button" className={styles.close} onClick={closeLightbox} aria-label="Fechar">
        ✕
      </button>
      {images.length > 1 && (
        <button
          type="button"
          className={`${styles.nav} ${styles.prev}`}
          onClick={(event) => {
            event.stopPropagation();
            goTo(activeIndex - 1);
          }}
          aria-label="Foto anterior"
        >
          ‹
        </button>
      )}
      <div className={styles.imageWrapper} onClick={(event) => event.stopPropagation()}>
        <Image
          src={images[activeIndex]}
          alt={`Foto ${activeIndex + 1} da notícia (ampliada)`}
          fill
          sizes="100vw"
          style={{ objectFit: "contain" }}
        />
      </div>
      {images.length > 1 && (
        <button
          type="button"
          className={`${styles.nav} ${styles.next}`}
          onClick={(event) => {
            event.stopPropagation();
            goTo(activeIndex + 1);
          }}
          aria-label="Próxima foto"
        >
          ›
        </button>
      )}
    </div>
  );
}
