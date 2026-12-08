"use client";

import Link from "next/link";
import type { MenuData } from "@/lib/types";
import styles from "./site-header.module.css";
import { useMobileMenu } from "./useMobileMenu";

interface SiteHeaderProps {
  menu: MenuData;
}

export default function SiteHeader({ menu }: SiteHeaderProps) {
  const { isOpen, toggle } = useMobileMenu();

  return (
    <header className={styles.wrapper}>
      <div className={styles.topBar}>
        <span>{menu.topBar.address}</span>
        <span>{menu.topBar.phone}</span>
      </div>
      <nav className={styles.nav}>
        <Link href="/" className={styles.logo}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`${process.env.NEXT_PUBLIC_API_URL}/media/site/logo-sjb-icon.png`}
            alt="Logotipo da Paróquia São João Batista"
            className={styles.logoImage}
          />
          <span className={styles.logoText}>
            <span className={styles.logoTitle}>{menu.logo.title}</span>
            <span className={styles.logoSubtitle}>{menu.logo.subtitle}</span>
          </span>
        </Link>
        <button
          type="button"
          className={styles.menuToggle}
          aria-label="Abrir menu"
          aria-expanded={isOpen}
          onClick={toggle}
        >
          ☰
        </button>
        <ul className={`${styles.links} ${isOpen ? styles.linksOpen : ""}`}>
          {menu.items.map((item) => (
            <li key={item.href}>
              <Link href={item.href}>{item.label}</Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
