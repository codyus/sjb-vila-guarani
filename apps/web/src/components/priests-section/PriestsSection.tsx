import styles from "./priests-section.module.css";

interface PriestsSectionProps {
  title?: string;
  subtitle?: string;
  bio?: string;
}

export default function PriestsSection({ title, subtitle, bio }: PriestsSectionProps) {
  if (!title && !subtitle && !bio) {
    return null;
  }

  return (
    <section className={styles.section}>
      {title && <h2 className={styles.title}>{title}</h2>}
      {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      {bio && <p className={styles.bio}>{bio}</p>}
    </section>
  );
}
