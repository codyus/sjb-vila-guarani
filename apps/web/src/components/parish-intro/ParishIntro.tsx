import styles from "./parish-intro.module.css";

interface ParishIntroProps {
  title?: string;
  paragraphs: string[];
}

export default function ParishIntro({ title, paragraphs }: ParishIntroProps) {
  if (!title && paragraphs.length === 0) {
    return null;
  }

  return (
    <section className={styles.section}>
      {title && <h2 className={styles.title}>{title}</h2>}
      {paragraphs.map((paragraph, index) => (
        <p className={styles.paragraph} key={index}>
          {paragraph}
        </p>
      ))}
    </section>
  );
}
