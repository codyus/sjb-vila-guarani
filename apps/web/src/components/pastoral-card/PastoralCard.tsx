import styles from "./pastoral-card.module.css";
import PhotoCarousel from "@/components/photo-carousel/PhotoCarousel";
import type { Pastoral } from "@/lib/types";

interface PastoralCardProps {
  pastoral: Pastoral;
}

export default function PastoralCard({ pastoral }: PastoralCardProps) {
  return (
    <article className={styles.card}>
      <h2 className={styles.title}>{pastoral.title}</h2>
      {pastoral.description && <p className={styles.description}>{pastoral.description}</p>}
      <PhotoCarousel images={pastoral.images} />
    </article>
  );
}
