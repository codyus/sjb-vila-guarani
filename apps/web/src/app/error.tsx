"use client";

import { useEffect } from "react";
import ErrorPage from "@/components/error-page/ErrorPage";

/**
 * Error boundary do app router: captura qualquer erro não tratado
 * lançado durante a renderização de uma página (inclusive falhas de
 * fetch para a API própria, ex.: backend fora do ar). Para a
 * requisição inicial (SSR), o Next.js responde com status HTTP 500 —
 * esta página só troca o conteúdo visual na mesma URL, não redireciona.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Erro não tratado na renderização:", error);
  }, [error]);

  return (
    <ErrorPage
      statusCode={500}
      title="Algo deu errado"
      message="Não foi possível carregar esta página agora. Tente novamente em alguns instantes."
      onRetry={reset}
    />
  );
}
