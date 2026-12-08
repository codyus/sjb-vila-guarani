"use client";

import { useEffect } from "react";

/**
 * Captura erros lançados dentro do próprio RootLayout (app/layout.tsx)
 * — error.tsx não cobre esses, só erros dentro de children. Precisa
 * renderizar <html>/<body> próprios porque substitui o layout raiz
 * inteiro. Estilo inline de propósito: não depende de nada que possa
 * ter falhado (fontes, CSS modules, componentes). O Next.js mantém a
 * resposta HTTP como 500 na requisição original.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Erro crítico no layout raiz:", error);
  }, [error]);

  return (
    <html lang="pt-BR">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "system-ui, sans-serif",
          padding: 24,
        }}
      >
        <div style={{ maxWidth: 420, textAlign: "center" }}>
          <span
            style={{
              display: "inline-block",
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: "0.08em",
              color: "#78403f",
              background: "rgba(0,0,0,0.04)",
              padding: "4px 12px",
              borderRadius: 999,
              marginBottom: 16,
            }}
          >
            500
          </span>
          <h1 style={{ fontSize: "1.6rem", margin: "0 0 12px" }}>Algo deu errado</h1>
          <p style={{ color: "#666", margin: "0 0 24px", lineHeight: 1.5 }}>
            Não foi possível carregar o site agora. Tente novamente em alguns
            instantes.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              padding: "11px 24px",
              fontSize: 14,
              fontWeight: 600,
              color: "#fff",
              background: "#78403f",
              border: "none",
              borderRadius: 999,
              cursor: "pointer",
            }}
          >
            Tentar novamente
          </button>
        </div>
      </body>
    </html>
  );
}
