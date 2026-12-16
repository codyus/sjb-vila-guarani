import type { ReactNode } from "react";
import Image from "next/image";
import styles from "./page-hero.module.css";

interface PageHeroProps {
  imageUrl: string;
  imageAlt: string;
  eyebrow?: string;
  title: string;
  summary?: string;
  imagePosition?: "default" | "cross" | "church";
  children?: ReactNode;
}

/**
 * Hero full-bleed reutilizável: foto de fundo + overlay em gradiente +
 * eyebrow + título grande (Playfair Display) + resumo opcional + slot
 * opcional para CTAs. Usado na home e, com o mesmo padrão visual, no
 * hero de post de "Acontece na Paróquia" (ver PostHero).
 */
export default function PageHero({
  imageUrl,
  imageAlt,
  eyebrow,
  title,
  summary,
  imagePosition = "default",
  children,
}: PageHeroProps) {
  return (
    <section className={`${styles.hero} ${imagePosition === "cross" ? styles.heroShort : ""}`}>
      <Image
        src={imageUrl}
        alt={imageAlt}
        fill
        priority
        quality={80}
        sizes="100vw"
        className={`${styles.image} ${imagePosition === "cross" ? styles.imageCross : ""} ${imagePosition === "church" ? styles.imageChurch : ""}`}
      />
      <div className={styles.overlay} />
      <div className={styles.content}>
        {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
        <h1 className={styles.title}>{title}</h1>
        {summary && <p className={styles.summary}>{summary}</p>}
        {children && <div className={styles.actions}>{children}</div>}
      </div>
    </section>
  );
}
