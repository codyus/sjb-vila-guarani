import styles from "./pastoral-card.module.css";
import PhotoCarousel from "@/components/photo-carousel/PhotoCarousel";
import type { Pastoral } from "@/lib/types";

interface PastoralCardProps {
  pastoral: Pastoral;
  /**
   * Posição do card na lista (0-based). Usada só para alternar a cor da
   * borda superior (accent / primary / dourado), espelhando o mockup
   * aprovado de Pastorais. Puramente visual, sem relação com os dados.
   */
  index: number;
}

const TOP_BORDER_CLASSES = [styles.topAccent, styles.topPrimary, styles.topGold];

export default function PastoralCard({ pastoral, index }: PastoralCardProps) {
  const topBorderClass = TOP_BORDER_CLASSES[index % TOP_BORDER_CLASSES.length];

  return (
    <article className={`${styles.card} ${topBorderClass}`}>
      <h2 className={styles.title}>{pastoral.title}</h2>
      {pastoral.subtitle && <p className={styles.subtitle}>{pastoral.subtitle}</p>}
      {pastoral.description && <p className={styles.description}>{pastoral.description}</p>}
      <PhotoCarousel images={pastoral.images} />
    </article>
  );
}
