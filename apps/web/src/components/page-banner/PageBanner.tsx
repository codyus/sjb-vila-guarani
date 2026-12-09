import Image from "next/image";
import styles from "./page-banner.module.css";

interface PageBannerProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  backgroundImage?: string;
  backgroundAlt?: string;
  showPattern?: boolean;
}

/**
 * Banner interno com foto de fundo, overlay graduado e conteúdo textual com
 * contraste suficiente para leitura. A textura sutil de cruzes é opcional
 * (showPattern, default true) e pode ser desligada quando a própria foto já
 * carrega efeito/textura suficiente (ex: página de Pastorais e Movimentos).
 */
export default function PageBanner({
  eyebrow,
  title,
  subtitle,
  backgroundImage,
  backgroundAlt = "",
  showPattern = true,
}: PageBannerProps) {
  return (
    <section className={styles.banner}>
      {backgroundImage && (
        <Image
          src={backgroundImage}
          alt={backgroundAlt}
          fill
          priority
          sizes="100vw"
          className={styles.image}
        />
      )}
      <div className={styles.overlay} aria-hidden="true" />
      {showPattern && (
        <svg className={styles.pattern} viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <pattern id="page-banner-cross" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M20 10 V30 M10 20 H30" stroke="#fff" strokeWidth="2" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#page-banner-cross)" />
        </svg>
      )}
      <div className={styles.content}>
        {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
        <h1 className={styles.title}>{title}</h1>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
    </section>
  );
}
