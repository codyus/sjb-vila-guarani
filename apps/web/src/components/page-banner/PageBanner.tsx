import styles from "./page-banner.module.css";

interface PageBannerProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
}

/**
 * Banner escuro com textura sutil de cruzes (SVG pattern), usado em topo
 * de páginas internas como Pastorais. Espelha o mockup aprovado em
 * design-mockups/pastorais.html.
 */
export default function PageBanner({ eyebrow, title, subtitle }: PageBannerProps) {
  return (
    <section className={styles.banner}>
      <svg className={styles.pattern} viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <pattern id="page-banner-cross" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M20 10 V30 M10 20 H30" stroke="#fff" strokeWidth="2" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#page-banner-cross)" />
      </svg>
      <div className={styles.content}>
        {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
        <h1 className={styles.title}>{title}</h1>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
    </section>
  );
}
