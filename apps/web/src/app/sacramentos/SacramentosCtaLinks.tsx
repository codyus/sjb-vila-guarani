"use client";

import styles from "./sacramentos.module.css";
import { trackEvent } from "@/lib/analytics";

interface SacramentosCtaLinksProps {
  whatsappHref: string;
  whatsappLabel: string;
  phoneHref: string;
  phoneLabel: string;
}

/**
 * Links de WhatsApp/telefone da página de Sacramentos. Separado em
 * client component só por causa dos onClick de analytics — eventos
 * EXCLUSIVOS desta página (sacramentos_whatsapp_click/sacramentos_phone_click),
 * diferentes dos eventos genéricos whatsapp_click do header/rodapé, para
 * dar pra medir especificamente o interesse em sacramentos (pedido do
 * Alexandre em 12/12/2026).
 */
export default function SacramentosCtaLinks({
  whatsappHref,
  whatsappLabel,
  phoneHref,
  phoneLabel,
}: SacramentosCtaLinksProps) {
  return (
    <div className={styles.ctaLinks}>
      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        className={styles.ctaLink}
        onClick={() => trackEvent("sacramentos_whatsapp_click", { page: "sacramentos" })}
      >
        Whatsapp {whatsappLabel}
      </a>
      <a
        href={phoneHref}
        className={styles.ctaLink}
        onClick={() => trackEvent("sacramentos_phone_click", { page: "sacramentos" })}
      >
        Telefone {phoneLabel}
      </a>
    </div>
  );
}
