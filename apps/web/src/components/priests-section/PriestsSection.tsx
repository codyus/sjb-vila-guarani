import styles from "./priests-section.module.css";

interface PriestsSectionProps {
  title?: string;
  subtitle?: string;
  bio?: string;
  imageUrl?: string;
}

/**
 * Desktop: foto à esquerda, card de texto semitransparente à direita
 * sobrepondo levemente a borda da foto (invertido em 2026-12-28 a
 * pedido da Pascom: o padre olha para a direita no frame, então com
 * a foto à esquerda o olhar aponta "para dentro" do texto, ficando
 * mais natural). Mobile: foto centralizada em cima, texto centralizado
 * embaixo, sem sobrepor a foto (empilhados).
 */
export default function PriestsSection({ title, subtitle, bio, imageUrl }: PriestsSectionProps) {
  if (!title && !subtitle && !bio) {
    return null;
  }

  return (
    <section className={styles.wrapper}>
      <div className={styles.frame}>
        {imageUrl && (
          <div className={styles.photoWrap}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={styles.photo} src={imageUrl} alt={subtitle || "Padres da paróquia"} loading="lazy" decoding="async" />
          </div>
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
