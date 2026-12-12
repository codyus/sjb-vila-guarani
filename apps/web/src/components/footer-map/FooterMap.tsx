"use client";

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

export default function FooterMap() {
  return (
    <div className={styles.wrapper}>
      <iframe
        className={styles.frame}
        src={MAP_EMBED_URL}
        title="Localização da Paróquia São João Batista da Vila Guarani"
        loading="lazy"
        scrolling="no"
        referrerPolicy="no-referrer-when-downgrade"
      />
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
