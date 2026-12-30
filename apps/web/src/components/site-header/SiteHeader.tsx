"use client";

import Link from "next/link";
import type { MenuData } from "@/lib/types";
import { mediaUrl } from "@/lib/media";
import styles from "./site-header.module.css";
import { useMobileMenu } from "./useMobileMenu";
import { useLayoutEffect } from "react";
import { trackEvent } from "@/lib/analytics";

interface SiteHeaderProps {
  menu: MenuData;
}

export default function SiteHeader({ menu }: SiteHeaderProps) {
  const { isOpen, toggle, close } = useMobileMenu();
  const whatsappDigits = menu.topBar.whatsapp.replace(/\D/g, "");
  const whatsappHref = `https://wa.me/55${whatsappDigits}`;

  useLayoutEffect(() => {
    const header = document.getElementById("site-header");
    if (!header) return;

    const updateHeaderHeight = () => {
      document.documentElement.style.setProperty(
        "--site-header-height",
        `${header.getBoundingClientRect().height}px`
      );
    };

    updateHeaderHeight();
    const observer = new ResizeObserver(updateHeaderHeight);
    observer.observe(header);
    window.addEventListener("resize", updateHeaderHeight);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateHeaderHeight);
    };
  }, [isOpen]);

  return (
    <header id="site-header" className={styles.wrapper}>
      <div className={styles.topBar}>
        <span className={styles.topBarAddress}>{menu.topBar.address}</span>
        <span className={styles.topBarPhone}>{menu.topBar.phone}</span>
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.topBarWhatsapp}
          onClick={() => trackEvent("whatsapp_click", { location: "header" })}
        >
          Whatsapp {menu.topBar.whatsapp}
        </a>
      </div>
      <nav className={styles.nav}>
        <Link href="/" className={styles.logo}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={mediaUrl("site/logo-sjb-header.jpg")}
            alt="Paróquia São João Batista - Vila Guarani"
            className={styles.logoImageFull}
            width={296}
            height={48}
            decoding="async"
            fetchPriority="high"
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
