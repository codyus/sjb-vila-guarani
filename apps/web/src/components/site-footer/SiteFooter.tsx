import type { MenuData } from "@/lib/types";
import { mediaUrl } from "@/lib/media";
import styles from "./site-footer.module.css";
import FooterMap from "@/components/footer-map/FooterMap";
import SocialIcon, { type SocialIconName } from "@/components/social-icon/SocialIcon";

interface SiteFooterProps {
  menu: MenuData;
  copyright?: string;
}

export default function SiteFooter({ menu, copyright }: SiteFooterProps) {
  const whatsappDigits = menu.topBar.whatsapp.replace(/\D/g, "");

  return (
    <footer className={styles.wrapper}>
      <FooterMap />
      <div className={styles.content}>
        <div className={styles.column}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={mediaUrl("site/logo-sjb.png")}
            alt="Paróquia São João Batista - Vila Guarani"
            className={styles.logoImage}
          />
          <p>{menu.topBar.address}</p>
          <p>{menu.topBar.phone}</p>
          <p>
            <a
              href={`https://wa.me/55${whatsappDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.whatsappLink}
            >
              <span className={styles.whatsappIcon}>
                <SocialIcon name="whatsapp" />
              </span>
              <span>{menu.topBar.whatsapp}</span>
            </a>
          </p>
        </div>
        <div className={styles.column}>
          <h3>Navegação</h3>
          {menu.items.map((item) => (
            <p key={item.href}>
              <a href={item.href}>{item.label}</a>
            </p>
          ))}
        </div>
        <div className={styles.column}>
          <h3>Redes sociais</h3>
          <div className={styles.socialLinks}>
            {menu.social.map((social) => (
              <a
                key={social.href}
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={social.label}
                title={social.label}
                className={styles.socialIconLink}
              >
                <SocialIcon name={social.icon as SocialIconName} />
              </a>
            ))}
          </div>
        </div>
      </div>
      <p className={styles.copyright}>
        {copyright || `© ${new Date().getFullYear()} Todos direitos reservados`}
      </p>
    </footer>
  );
}
