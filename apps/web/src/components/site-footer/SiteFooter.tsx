import type { MenuData } from "@/lib/types";
import styles from "./site-footer.module.css";
import FooterMap from "@/components/footer-map/FooterMap";
import SocialIcon, { type SocialIconName } from "@/components/social-icon/SocialIcon";

interface SiteFooterProps {
  menu: MenuData;
  copyright?: string;
}

export default function SiteFooter({ menu, copyright }: SiteFooterProps) {
  return (
    <footer className={styles.wrapper}>
      <FooterMap />
      <div className={styles.content}>
        <div className={styles.column}>
          <div className={styles.logoBox}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`${process.env.NEXT_PUBLIC_API_URL}/media/site/logo-sjb-header.jpg`}
              alt="Paróquia São João Batista - Vila Guarani"
              className={styles.logoImage}
            />
          </div>
          <p>{menu.topBar.address}</p>
          <p>{menu.topBar.phone}</p>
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
