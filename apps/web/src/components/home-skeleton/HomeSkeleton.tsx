import styles from "./home-skeleton.module.css";

/**
 * Skeleton visível durante o carregamento (Suspense) dos dados da home,
 * evitando qualquer tela em branco enquanto a API própria responde.
 */
export default function HomeSkeleton() {
  return (
    <div className={styles.skeletonWrapper} aria-busy="true" aria-label="Carregando conteúdo">
      <div className={styles.skeletonBanner} />
      <div className={styles.skeletonTitle} />
      <div className={styles.skeletonLine} style={{ width: "70%" }} />
      <div className={styles.skeletonLine} style={{ width: "55%" }} />
      <div className={styles.skeletonTitle} />
      <div className={styles.skeletonRow}>
        {Array.from({ length: 4 }).map((_, index) => (
          <div className={styles.skeletonCard} key={index} />
        ))}
      </div>
    </div>
  );
}
