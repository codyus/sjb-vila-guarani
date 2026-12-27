"use client";

import { useState } from "react";
import Image from "next/image";
import styles from "./christmas-highlight.module.css";

const FULL_IMAGE_SRC = "/images/natal-fim-de-ano-2026.jpg";
const GENERIC_THUMB_SRC = "/images/natal-decoracao-generica.jpg";
const IMAGE_ALT = "Programação de Natal e Fim de Ano 2026 da Paróquia São João Batista";

export default function ChristmasHighlight() {
  const [isOpen, setIsOpen] = useState(false);

  const openModal = () => setIsOpen(true);
  const closeModal = () => setIsOpen(false);

  return (
    <div className={styles.wrap}>
      <button type="button" className={styles.card} onClick={openModal} aria-haspopup="dialog">
        <span className={styles.cardBg}>
          {/* Imagem decorativa genérica, não o flyer em si: o flyer foi
              desenhado para impressão (texto denso) e fica ilegível numa
              miniatura — feedback do Alexandre em dez/2026. O flyer real
              continua acessível em tamanho grande no modal ao clicar. */}
          <Image
            src={GENERIC_THUMB_SRC}
            alt=""
            aria-hidden="true"
            fill
            sizes="(min-width: 640px) 420px, 100vw"
            className={styles.cardBgImage}
          />
        </span>
        <span className={styles.cardOverlay}>
          <span className={styles.cardTitle}>Programação de Natal e Fim de Ano 2026</span>
          <span className={styles.cardHint}>Toque para ver em tamanho grande e salvar</span>
        </span>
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
    </div>
  );
}
