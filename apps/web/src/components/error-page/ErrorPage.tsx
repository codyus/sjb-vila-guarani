import Link from "next/link";
import styles from "./error-page.module.css";

interface ErrorPageProps {
  /** Código HTTP real do erro, só para exibição (a resposta HTTP real
   * é definida pelo Next.js via not-found.tsx/error.tsx, não por aqui). */
  statusCode: number;
  title: string;
  message: string;
  /** Mostra um botão "Tentar novamente" que chama reset() (erros 5xx). */
  onRetry?: () => void;
}

/**
 * UI compartilhada pelas páginas de erro (404 em not-found.tsx, 500 em
 * error.tsx/global-error.tsx). Mantém a identidade visual do site —
 * não é um redirecionamento para outra URL: o Next.js renderiza este
 * conteúdo na MESMA URL que gerou o erro, preservando o status HTTP
 * real (404 ou 500) na resposta enviada ao navegador.
 */
export default function ErrorPage({ statusCode, title, message, onRetry }: ErrorPageProps) {
  return (
    <div className={styles.wrapper}>
      <div className={styles.card}>
        <span className={styles.code}>{statusCode}</span>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.message}>{message}</p>
        <div className={styles.actions}>
          <Link href="/" className={styles.primaryButton}>
            Voltar para o início
          </Link>
          {onRetry && (
            <button type="button" className={styles.secondaryButton} onClick={onRetry}>
              Tentar novamente
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
