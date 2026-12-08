"use client";

import { useState } from "react";
import Image from "next/image";
import styles from "./post-gallery.module.css";

interface PostGalleryProps {
  images: string[];
}

/**
 * Galeria para a página de detalhe da notícia: mostra a imagem ativa em
 * destaque (bem maior que a miniatura usada no carrossel padrão) e uma
 * tira de miniaturas abaixo. Clicar na imagem grande abre um lightbox em
 * tela cheia com navegação. Diferente de <PhotoCarousel>, que é usado em
 * listagens (pastorais, missa presencial) com imagens pequenas — aqui o
 * objetivo é a foto ser protagonista do conteúdo.
 */
export default function PostGallery({ images }: PostGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  if (images.length === 0) {
    return null;
  }

  const goTo = (index: number) => {
    setActiveIndex((index + images.length) % images.length);
  };

  return (
    <div className={styles.gallery}>
      <button
        type="button"
        className={styles.heroButton}
        onClick={() => setLightboxOpen(true)}
        aria-label="Ampliar imagem"
      >
        <div className={styles.hero}>
          <Image
            src={images[activeIndex]}
            alt={`Foto ${activeIndex + 1} da notícia`}
            fill
            sizes="(max-width: 800px) 100vw, 800px"
            priority={activeIndex === 0}
          />
          <span className={styles.heroHint}>Clique para ampliar</span>
        </div>
      </button>

      {images.length > 1 && (
        <div className={styles.thumbStrip}>
          {images.map((image, index) => (
            <button
              key={image}
              type="button"
              className={`${styles.thumb} ${index === activeIndex ? styles.thumbActive : ""}`}
              onClick={() => goTo(index)}
              aria-label={`Ver foto ${index + 1}`}
            >
              <Image src={image} alt="" fill sizes="80px" />
            </button>
          ))}
        </div>
      )}

      {lightboxOpen && (
        <div
          className={styles.lightbox}
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            className={styles.lightboxClose}
            onClick={() => setLightboxOpen(false)}
            aria-label="Fechar"
          >
            ✕
          </button>
          {images.length > 1 && (
            <button
              type="button"
              className={`${styles.lightboxNav} ${styles.lightboxPrev}`}
              onClick={(event) => {
                event.stopPropagation();
                goTo(activeIndex - 1);
              }}
              aria-label="Foto anterior"
            >
              ‹
            </button>
          )}
          <div className={styles.lightboxImageWrapper} onClick={(event) => event.stopPropagation()}>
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
              className={`${styles.lightboxNav} ${styles.lightboxNext}`}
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
      )}
    </div>
  );
}
