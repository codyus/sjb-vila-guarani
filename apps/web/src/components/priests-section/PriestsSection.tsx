import styles from "./priests-section.module.css";

interface PriestsSectionProps {
  title?: string;
  subtitle?: string;
  bio?: string;
  imageUrl?: string;
}

export default function PriestsSection({ title, subtitle, bio, imageUrl }: PriestsSectionProps) {
  if (!title && !subtitle && !bio) {
    return null;
  }

  return (
    <section className={styles.wrapper}>
      <div className={styles.section}>
        {imageUrl && (
          <div className={styles.imageWrap}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageUrl} alt={subtitle || "Padres da paróquia"} loading="lazy" />
          </div>
        )}
        <div className={styles.text}>
          {title && <h2 className={styles.title}>{title}</h2>}
          {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          {bio && <p className={styles.bio}>{bio}</p>}
        </div>
      </div>
    </section>
  );
}
