"use client";

/**
 * Hook de interação do menu de navegação: controla abertura/fechamento do
 * menu mobile. Mantém toda a lógica de estado fora do JSX do componente.
 */
import { useCallback, useState } from "react";

export function useMobileMenu() {
  const [isOpen, setIsOpen] = useState(false);

  const toggle = useCallback(() => setIsOpen((prev) => !prev), []);
  const close = useCallback(() => setIsOpen(false), []);

  return { isOpen, toggle, close };
}
