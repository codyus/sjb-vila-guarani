import styles from "./admin-page-skeleton.module.css";

interface AdminPageSkeletonProps {
  /** Mostra o bloco de cabeçalho (eyebrow + título). Default: true. */
  showHeading?: boolean;
  /** Quantidade de linhas de placeholder no corpo. Default: 4. */
  rows?: number;
}

/**
 * Skeleton padrão de carregamento para TODAS as telas do admin.
 *
 * Substitui o texto cru "Carregando…" (fora do padrão visual do
 * admin) por um placeholder com shimmer, consistente com o layout
 * real das telas (cabeçalho com eyebrow+título + painel branco com
 * linhas), tanto no gate de autenticação (loading/!user/!isAdmin)
 * quanto no estado de "fetching" dos dados específicos da página.
 *
 * Uso típico:
 *   if (loading || !user || isAdmin !== true) return <AdminPageSkeleton />;
 *   ...
 *   {fetching ? <AdminPageSkeleton showHeading={false} rows={3} /> : (...)}
 */
export default function AdminPageSkeleton({ showHeading = true, rows = 4 }: AdminPageSkeletonProps) {
  return (
    <div className={styles.wrapper} aria-busy="true" aria-label="Carregando conteúdo">
      {showHeading && (
        <div className={styles.headingRow}>
          <div className={styles.eyebrow} />
          <div className={styles.title} />
        </div>
      )}
      <div className={styles.panel}>
        {Array.from({ length: rows }).map((_, index) => (
          <div className={styles.row} key={index} />
        ))}
      </div>
    </div>
  );
}
