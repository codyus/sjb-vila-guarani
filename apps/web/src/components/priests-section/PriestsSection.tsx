import styles from "./priests-section.module.css";

interface PriestsSectionProps {
  title?: string;
  subtitle?: string;
  bio?: string;
  imageUrl?: string;
}

/**
 * Foto grande (enquadrada no rosto/peito) ocupando a largura da seção, com
 * um box de texto menor e semitransparente flutuando por cima, no canto
 * inferior direito, sem cobrir os rostos. Layout aprovado em prévia
 * estática antes da implementação (ver PR #49).
 */
export default function PriestsSection({ title, subtitle, bio, imageUrl }: PriestsSectionProps) {
  if (!title && !subtitle && !bio) {
    return null;
  }

  return (
    <section className={styles.wrapper}>
      <div className={styles.frame}>
        {imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={styles.photo} src={imageUrl} alt={subtitle || "Padres da paróquia"} loading="lazy" decoding="async" />
        )}
        <div className={styles.textBox}>
          {title && <h2 className={styles.title}>{title}</h2>}
          {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          {bio && <p className={styles.bio}>{bio}</p>}
        </div>
      </div>
    </section>
  );
}
