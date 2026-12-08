"use client";

import Link from "next/link";
import type { MenuData } from "@/lib/types";
import { mediaUrl } from "@/lib/media";
import styles from "./site-header.module.css";
import { useMobileMenu } from "./useMobileMenu";

interface SiteHeaderProps {
  menu: MenuData;
}

export default function SiteHeader({ menu }: SiteHeaderProps) {
  const { isOpen, toggle, close } = useMobileMenu();

  return (
    <header id="site-header" className={styles.wrapper}>
      <div className={styles.topBar}>
        <span className={styles.topBarAddress}>{menu.topBar.address}</span>
        <span>{menu.topBar.phone}</span>
      </div>
      <nav className={styles.nav}>
        <Link href="/" className={styles.logo}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={mediaUrl("site/logo-sjb-header.jpg")}
            alt="Paróquia São João Batista - Vila Guarani"
            className={styles.logoImageFull}
          />
        </Link>
        <button
          type="button"
          className={styles.menuToggle}
          aria-label={isOpen ? "Fechar menu" : "Abrir menu"}
          aria-expanded={isOpen}
          onClick={toggle}
        >
          <span className={`${styles.menuIcon} ${isOpen ? styles.menuIconOpen : ""}`} />
        </button>
        <ul className={`${styles.links} ${isOpen ? styles.linksOpen : ""}`}>
          {menu.items.map((item) => (
            <li key={item.href}>
              <Link href={item.href} onClick={close}>
                {item.label}
              </Link>
            </li>
          ))}
          <li className={styles.mobileAddress}>{menu.topBar.address}</li>
        </ul>
      </nav>
    </header>
  );
}
