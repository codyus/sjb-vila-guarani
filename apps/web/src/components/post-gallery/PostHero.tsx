"use client";

import Image from "next/image";
import Link from "next/link";
import { usePostGallery } from "./post-gallery-context";
import styles from "./post-hero.module.css";

interface PostHeroProps {
  title: string;
}

/**
 * Hero full-bleed da página de detalhe de um post: primeira foto + overlay
 * em gradiente + título do post sobreposto (mesmo padrão visual de
 * <PageHero>, usado na home e no contato). Substitui o H1 solto que
 * existia abaixo da galeria. Clicável: abre o lightbox na foto 0.
 */
export default function PostHero({ title }: PostHeroProps) {
  const { images, openLightbox } = usePostGallery();

  if (images.length === 0) {
    return null;
  }

  return (
    <div
      className={styles.heroButton}
      onClick={() => openLightbox(0)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openLightbox(0);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label="Ampliar imagem"
    >
      <span className={styles.hero}>
        <Image
          src={images[0]}
          alt={title}
          fill
          priority
          sizes="100vw"
          className={styles.image}
        />
        <span className={styles.overlay} />
        <span className={styles.content}>
          <Link
            href="/acontece-na-paroquia"
            className={styles.backLink}
            onClick={(event) => event.stopPropagation()}
          >
            Acontece na Paróquia
          </Link>
          <span className={styles.title}>{title}</span>
        </span>
      </span>
    </div>
  );
}
