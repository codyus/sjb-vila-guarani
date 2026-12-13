"use client";

import { useState } from "react";
import Image from "next/image";
import styles from "./christmas-highlight.module.css";

const FULL_IMAGE_SRC = "/images/natal-fim-de-ano-2026.jpg";
const THUMB_IMAGE_SRC = "/images/natal-fim-de-ano-2026-thumb.jpg";
const IMAGE_ALT = "Programação de Natal e Fim de Ano 2026 da Paróquia São João Batista";

export default function ChristmasHighlight() {
  const [isOpen, setIsOpen] = useState(false);

  const openModal = () => setIsOpen(true);
  const closeModal = () => setIsOpen(false);

  return (
    <section className={styles.section}>
      <button type="button" className={styles.card} onClick={openModal} aria-haspopup="dialog">
        <div className={styles.thumbWrap}>
          <Image src={THUMB_IMAGE_SRC} alt={IMAGE_ALT} fill sizes="(max-width: 600px) 220px, 320px" />
        </div>
        <div className={styles.cardText}>
          <span className={styles.cardTitle}>Programação de Natal e Fim de Ano 2026</span>
          <span className={styles.cardHint}>Toque para ver em tamanho grande e salvar</span>
        </div>
      </button>

      {isOpen && (
        <div
          className={styles.overlay}
          role="dialog"
          aria-modal="true"
          aria-label="Programação de Natal e Fim de Ano 2026"
          onClick={closeModal}
        >
          <button type="button" className={styles.closeButton} onClick={closeModal} aria-label="Fechar">
            ×
          </button>
          <div className={styles.modalImageWrap} onClick={(event) => event.stopPropagation()}>
            <Image
              src={FULL_IMAGE_SRC}
              alt={IMAGE_ALT}
              fill
              sizes="90vw"
              className={styles.modalImage}
            />
            <a
              href={FULL_IMAGE_SRC}
              download="natal-fim-de-ano-2026.jpg"
              className={styles.downloadButton}
              onClick={(event) => event.stopPropagation()}
            >
              Salvar imagem
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
