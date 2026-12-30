"use client";

import { signOut } from "firebase/auth";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { getFirebaseAuth } from "@/lib/firebaseClient";
import { useAdminAuth } from "./AdminAuthContext";
import AtendimentosWidget from "./AtendimentosWidget";
import styles from "./admin-shell.module.css";

const NAV_ITEMS = [
  { href: "/admin/noticias", label: "Notícias" },
  { href: "/admin/home-hero", label: "Hero da home" },
  { href: "/admin/home-banners", label: "Banners da home" },
  { href: "/admin/home-carousels", label: "Galerias da home" },
  { href: "/admin/sobre-padres", label: "Sobre os Padres" },
  { href: "/admin/pastorais", label: "Pastorais" },
  { href: "/admin/sacramentos", label: "Sacramentos" },
  { href: "/admin/contatos", label: "Contatos" },
  { href: "/admin/missa-presencial", label: "Missa presencial" },
  { href: "/admin/usuarios", label: "Usuários administrativos" },
  { href: "/admin/conexoes-mcp", label: "Conexões MCP" },
  { href: "/admin/logs", label: "Logs administrativos" },
];

/** Itens visíveis apenas para superadmin (gestão de usuários e logs de auditoria). */
const SUPERADMIN_ONLY_HREFS = ["/admin/usuarios", "/admin/logs"];

/**
 * Casca visual do painel administrativo: header simples no topo e menu
 * fixo à esquerda em telas largas (vira barra horizontal rolável em
 * telas pequenas). O conteúdo de cada página fica no miolo, dentro de
 * <main>. Não é aplicada na tela de login nem enquanto a sessão ainda
 * está carregando, para não "piscar" chrome antes do redirecionamento.
 */
export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, loading, isSuperAdmin } = useAdminAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  if (pathname === "/admin/login" || loading || !user) {
    return <>{children}</>;
  }

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <button
          type="button"
          className={styles.menuToggle}
          aria-label="Abrir menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          ☰
        </button>
        <Link className={styles.brand} href="/admin">Painel administrativo</Link>
        <div className={styles.headerRight}>
          <span className={styles.userEmail}>{user.email}</span>
          <button type="button" className={styles.logoutButton} onClick={() => signOut(getFirebaseAuth())}>
            Sair
          </button>
        </div>
      </header>
      <div className={styles.body}>
        <nav
          className={`${styles.sidebar} ${menuOpen ? styles.sidebarOpen : ""}`}
          aria-label="Navegação do admin"
        >
          {NAV_ITEMS.filter((item) => !SUPERADMIN_ONLY_HREFS.includes(item.href) || isSuperAdmin === true).map((item) => {
            const isActive = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`${styles.navLink} ${isActive ? styles.navLinkActive : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <main className={styles.content}>{children}</main>
      </div>
      <AtendimentosWidget />
    </div>
  );
}
