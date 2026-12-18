"use client";

import { useEffect } from "react";
import { getFirebasePerformance } from "@/lib/firebaseClient";

/**
 * Dispara a inicialização do Firebase Performance Monitoring assim que
 * o app monta no navegador. Não renderiza nada: a instrumentação de
 * performance (page load, network requests) é automática a partir da
 * chamada de `getPerformance()` dentro de `firebaseClient.ts`.
 *
 * `useEffect` garante que isso só roda no client após a hidratação —
 * nunca durante SSR/build, onde `getFirebasePerformance()` já é no-op
 * por conta do guard de `typeof window` na própria lib.
 */
export function FirebasePerformanceInit(): null {
  useEffect(() => {
    try {
      getFirebasePerformance();
    } catch (error) {
      // Defesa extra: mesmo se getFirebasePerformance() lançar por algum
      // motivo inesperado, isso nunca pode derrubar o root layout.
      console.error("FirebasePerformanceInit falhou:", error);
    }
  }, []);

  return null;
}
