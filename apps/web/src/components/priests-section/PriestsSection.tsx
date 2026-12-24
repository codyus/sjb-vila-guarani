import styles from "./priests-section.module.css";

interface PriestsSectionProps {
  title?: string;
  subtitle?: string;
  bio?: string;
  imageUrl?: string;
}

/**
 * Desktop: foto à direita, card de texto semitransparente à esquerda
 * sobrepondo levemente a borda da foto. Mobile: foto centralizada em
 * cima, texto centralizado embaixo, sem sobrepor a foto (empilhados).
 * Layout aprovado em prévia estática (mockup HTML) antes da implementação.
 */
export default function PriestsSection({ title, subtitle, bio, imageUrl }: PriestsSectionProps) {
  if (!title && !subtitle && !bio) {
    return null;
  }

  return (
    <section className={styles.wrapper}>
      <div className={styles.frame}>
        <div className={styles.textBox}>
          {title && <h2 className={styles.title}>{title}</h2>}
          {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          {bio && <p className={styles.bio}>{bio}</p>}
        </div>
        {imageUrl && (
          <div className={styles.photoWrap}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={styles.photo} src={imageUrl} alt={subtitle || "Padres da paróquia"} loading="lazy" decoding="async" />
          </div>
        )}
      </div>
    </section>
  );
}
