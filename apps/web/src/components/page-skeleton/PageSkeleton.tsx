import styles from "./page-skeleton.module.css";

/**
 * Skeleton genérico para páginas internas (Missa Presencial, Pastorais,
 * Contato) carregadas via Suspense enquanto a API própria responde.
 */
export default function PageSkeleton() {
  return (
    <div className={styles.skeletonWrapper} aria-busy="true" aria-label="Carregando conteúdo">
      <div className={styles.skeletonTitle} />
      <div className={styles.skeletonLine} style={{ width: "90%" }} />
      <div className={styles.skeletonLine} style={{ width: "75%" }} />
      <div className={styles.skeletonLine} style={{ width: "60%" }} />
      <div className={styles.skeletonRow}>
        {Array.from({ length: 3 }).map((_, index) => (
          <div className={styles.skeletonCard} key={index} />
        ))}
      </div>
    </div>
  );
}
