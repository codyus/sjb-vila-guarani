"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./footer-map.module.css";
import { trackEvent } from "@/lib/analytics";

/**
 * Mapa embutido do Google Maps, replicando o mesmo embed presente no
 * rodapé do site original (saojoaobatistavilaguarani.com.br), extraído
 * diretamente do HTML da home antiga: endereço real da paróquia
 * (Av. do Café, 688 - Vila Guarani, São Paulo - SP).
 */
const MAP_EMBED_URL =
  "https://maps.google.com/maps?t=m&output=embed&iwloc=near&z=12&q=Av.+do+Caf%C3%A9%2C+688+-+Vila+Guarani%2C+S%C3%A3o+Paulo+-+SP@-23.632291,-46.636125";
const MAP_LINK_URL =
  "https://www.google.com/maps/search/?api=1&query=Av.+do+Caf%C3%A9%2C+688+-+Vila+Guarani%2C+S%C3%A3o+Paulo+-+SP";

/**
 * Bug recorrente (relatado em produção, mobile): o mapa às vezes renderiza
 * minúsculo, ancorado no canto superior esquerdo do card, deixando o
 * restante do card vazio. A CAIXA do iframe sempre mediu o tamanho certo
 * (100% da largura, altura fixa por CSS) — o problema é o DOCUMENTO
 * interno do Google Maps (cross-origin, fora do nosso controle via CSS),
 * que calcula o próprio tamanho de render UMA VEZ, no momento em que o
 * iframe é montado/carregado. Se isso acontecer antes do layout da página
 * estabilizar (ex.: `loading="lazy"` nativo disparando enquanto webfonts/
 * imagens acima ainda estão causando reflow, ou durante a animação de um
 * carrossel logo acima do rodapé), o Google "trava" o render num tamanho
 * errado e nunca mais corrige sozinho, mesmo com o iframe depois medindo
 * 100% de largura normalmente.
 *
 * Correção: não usar `loading="lazy"` nativo. Em vez disso, só colocamos
 * `src` no iframe depois de confirmar, via IntersectionObserver +
 * ResizeObserver, que o card está visível E que a largura do wrapper já
 * parou de mudar (layout estável) por pelo menos um ciclo de animação.
 * Se o wrapper ainda assim mudar de largura logo depois do mount (ex.:
 * fonte carregando tarde), remontamos o iframe (troca de `key`) para o
 * Google recalcular do zero com a largura final.
 */
const STABLE_DELAY_MS = 150;
const RESIZE_WATCH_MS = 2000;
const RESIZE_THRESHOLD_PX = 4;

export default function FooterMap() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    let stableTimer: ReturnType<typeof setTimeout> | null = null;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            // Espera um ciclo curto antes de montar o iframe, para dar
            // chance a reflows (webfonts, imagens, carrossel) em
            // andamento no exato instante da interseção terminarem antes
            // do Google medir a largura do container.
            stableTimer = setTimeout(() => setShouldLoad(true), STABLE_DELAY_MS);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(wrapper);

    return () => {
      observer.disconnect();
      if (stableTimer) clearTimeout(stableTimer);
    };
  }, []);

  useEffect(() => {
    if (!shouldLoad) return;
    const wrapper = wrapperRef.current;
    if (!wrapper || typeof ResizeObserver === "undefined") return;

    const widthAtMount = wrapper.getBoundingClientRect().width;
    let triggered = false;

    const resizeObserver = new ResizeObserver((entries) => {
      if (triggered) return;
      for (const entry of entries) {
        const width = entry.contentRect.width;
        if (Math.abs(width - widthAtMount) > RESIZE_THRESHOLD_PX) {
          triggered = true;
          // Remonta o iframe com a largura final já estável, para o
          // Google Maps recalcular o render do zero.
          setReloadKey((key) => key + 1);
          resizeObserver.disconnect();
          break;
        }
      }
    });

    resizeObserver.observe(wrapper);
    const stopWatching = setTimeout(() => resizeObserver.disconnect(), RESIZE_WATCH_MS);

    return () => {
      resizeObserver.disconnect();
      clearTimeout(stopWatching);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldLoad, reloadKey]);

  return (
    <div className={styles.wrapper} ref={wrapperRef}>
      {shouldLoad && (
        <iframe
          key={reloadKey}
          className={styles.frame}
          src={MAP_EMBED_URL}
          title="Localização da Paróquia São João Batista da Vila Guarani"
          scrolling="no"
          referrerPolicy="no-referrer-when-downgrade"
        />
      )}
      {!shouldLoad && <div className={styles.placeholder} aria-hidden="true" />}
      <a
        className={styles.link}
        href={MAP_LINK_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackEvent("map_click")}
      >
        Ver no mapa
      </a>
    </div>
  );
}
