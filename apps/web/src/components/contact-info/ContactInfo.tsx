import styles from "./contact-info.module.css";
import type { MenuData } from "@/lib/types";

interface ContactInfoProps {
  menu: MenuData;
}

export default function ContactInfo({ menu }: ContactInfoProps) {
  const whatsappDigits = menu.topBar.whatsapp.replace(/\D/g, "");

  return (
    <section className={styles.section}>
      <h1 className={styles.title}>Contato</h1>
      <div className={styles.grid}>
        <div className={styles.block}>
          <h2 className={styles.blockTitle}>Endereço</h2>
          <p>{menu.topBar.address}</p>
        </div>
        <div className={styles.block}>
          <h2 className={styles.blockTitle}>Telefone</h2>
          <p>
            <a href={`tel:${menu.topBar.phone.replace(/\D/g, "")}`}>{menu.topBar.phone}</a>
          </p>
        </div>
        <div className={styles.block}>
          <h2 className={styles.blockTitle}>WhatsApp</h2>
          <p>
            <a href={`https://wa.me/55${whatsappDigits}`} target="_blank" rel="noopener noreferrer">
              {menu.topBar.whatsapp}
            </a>
          </p>
        </div>
        <div className={styles.block}>
          <h2 className={styles.blockTitle}>Redes sociais</h2>
          <div className={styles.socialLinks}>
            {menu.social.map((social) => (
              <a key={social.href} href={social.href} target="_blank" rel="noopener noreferrer">
                {social.label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
