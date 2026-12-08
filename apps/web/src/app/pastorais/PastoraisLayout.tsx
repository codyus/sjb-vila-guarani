"use client";

import styles from "./pastorais.module.css";
import PastoralCard from "@/components/pastoral-card/PastoralCard";
import type { Pastoral } from "@/lib/types";

interface PastoraisLayoutProps {
  pastorais: Pastoral[];
}

/**
 * Client component: precisa rodar no navegador para fazer o scroll suave
 * até cada pastoral quando o item do menu lateral é clicado.
 */
export default function PastoraisLayout({ pastorais }: PastoraisLayoutProps) {
  const handleNavClick = (event: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    event.preventDefault();
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      history.replaceState(null, "", `#${id}`);
    }
  };

  return (
    <div className={styles.layout}>
      <nav className={styles.sidebar} aria-label="Lista de pastorais">
        <h2 className={styles.sidebarTitle}>Pastorais</h2>
        <ul className={styles.sidebarList}>
          {pastorais.map((pastoral) => (
            <li key={pastoral.id}>
              <a
                href={`#${pastoral.id}`}
                className={styles.sidebarLink}
                onClick={(event) => handleNavClick(event, pastoral.id)}
              >
                {pastoral.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className={styles.content}>
        {pastorais.map((pastoral) => (
          <div key={pastoral.id} id={pastoral.id} className={styles.anchor}>
            <PastoralCard pastoral={pastoral} />
          </div>
        ))}
      </div>
    </div>
  );
}
