"use client";

import Image from "next/image";
import { usePostGallery } from "./post-gallery-context";
import styles from "./post-photo-grid.module.css";

/**
 * Galeria secundária exibida após o primeiro parágrafo do conteúdo de um
 * post, com as fotos remanescentes (todas exceto a primeira, já usada no
 * hero). Clicar em qualquer foto abre o mesmo lightbox do hero, navegando
 * pelo conjunto completo de fotos do post. Não é renderizada quando o post
 * tem só 1 foto (ver page.tsx).
 */
export default function PostPhotoGrid() {
  const { images, openLightbox } = usePostGallery();
  const remainingImages = images.slice(1);

  if (remainingImages.length === 0) {
    return null;
  }

  return (
    <div className={styles.grid}>
      {remainingImages.map((image, offset) => {
        const realIndex = offset + 1;
        return (
          <button
            key={image}
            type="button"
            className={styles.item}
            onClick={() => openLightbox(realIndex)}
            aria-label={`Ampliar foto ${realIndex + 1}`}
          >
            {/* alt vazio é intencional: o <button> pai já expõe o nome acessível
                via aria-label ("Ampliar foto N"); duplicar a descrição na <Image>
                faria leitores de tela anunciarem o mesmo texto duas vezes. */}
            <Image src={image} alt="" fill sizes="(max-width: 640px) 50vw, 240px" className={styles.image} />
          </button>
        );
      })}
    </div>
  );
}
