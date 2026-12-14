"use client";

import styles from "./bazar-solidario.module.css";
import { trackEvent } from "@/lib/analytics";

interface BazarSolidarioCtaLinksProps {
  whatsappHref: string;
  whatsappLabel: string;
  phoneHref: string;
  phoneLabel: string;
}

/**
 * Links de WhatsApp/telefone da página de Bazar Solidário. Separado em
 * client component só por causa dos onClick de analytics, com eventos
 * exclusivos desta página (bazar_solidario_whatsapp_click/
 * bazar_solidario_phone_click) — mesmo padrão de SacramentosCtaLinks.
 */
export default function BazarSolidarioCtaLinks({
  whatsappHref,
  whatsappLabel,
  phoneHref,
  phoneLabel,
}: BazarSolidarioCtaLinksProps) {
  return (
    <div className={styles.ctaLinks}>
      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        className={styles.ctaLink}
        onClick={() => trackEvent("bazar_solidario_whatsapp_click", { page: "bazar-solidario" })}
      >
        Whatsapp {whatsappLabel}
      </a>
      <a
        href={phoneHref}
        className={styles.ctaLink}
        onClick={() => trackEvent("bazar_solidario_phone_click", { page: "bazar-solidario" })}
      >
        Telefone {phoneLabel}
      </a>
    </div>
  );
}
