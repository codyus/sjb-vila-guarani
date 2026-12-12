declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
  }
}

/**
 * Envia um evento customizado para o dataLayer do GTM (container
 * GTM-TFFTXJV, já carregado em components/analytics/GoogleTagManager.tsx).
 * Não cria tags/triggers no GTM — isso é feito manualmente no painel do
 * Google Tag Manager usando o nome do evento e os parâmetros abaixo.
 *
 * Seguro de chamar em SSR (no-op): só empurra pro dataLayer quando
 * executado no navegador.
 */
export function trackEvent(eventName: string, params?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer ?? [];
  window.dataLayer.push({ event: eventName, ...params });
}
