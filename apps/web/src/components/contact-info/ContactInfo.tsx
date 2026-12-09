import Image from "next/image";
import styles from "./contact-info.module.css";
import type { MenuData } from "@/lib/types";
import SocialIcon from "@/components/social-icon/SocialIcon";
import { mediaUrl } from "@/lib/media";

interface ContactInfoProps {
  menu: MenuData;
}

export default function ContactInfo({ menu }: ContactInfoProps) {
  const whatsappDigits = menu.topBar.whatsapp.replace(/\D/g, "");
  const whatsappHref = `https://wa.me/55${whatsappDigits}`;

  return (
    <section className={styles.section}>
      <h1 className={styles.title}>Fale com a Paróquia</h1>
      <div className={styles.layout}>
        <div className={styles.photoWrapper}>
          <Image
            src={mediaUrl("contato/fachada-igreja.jpg")}
            alt="Fachada da Igreja São João Batista - Vila Guarani"
            fill
            className={styles.photo}
            sizes="(max-width: 768px) 100vw, 50vw"
          />
          <p className={styles.photoCaption}>Fachada da Paróquia São João Batista da Vila Guarani</p>
        </div>
        <div className={styles.list}>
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
            <p className={styles.iconRow}>
              <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className={styles.iconLink}>
                <SocialIcon name="whatsapp" />
                {menu.topBar.whatsapp}
              </a>
            </p>
          </div>
          <div className={styles.block}>
            <h2 className={styles.blockTitle}>Redes sociais</h2>
            <div className={styles.socialLinks}>
              {menu.social.map((social) => (
                <a
                  key={social.href}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.iconLink}
                  aria-label={social.label}
                >
                  <SocialIcon name={social.icon as "instagram" | "facebook"} />
                </a>
              ))}
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.iconLink}
                aria-label="WhatsApp"
              >
                <SocialIcon name="whatsapp" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
