"use client";

import { useMemo, useState } from "react";
import styles from "./pastorais.module.css";
import PastoralCard from "@/components/pastoral-card/PastoralCard";
import type { Pastoral } from "@/lib/types";
import { normalizeSearchText } from "@/lib/normalizeSearchText";
import { trackEvent } from "@/lib/analytics";

interface PastoraisLayoutProps {
  pastorais: Pastoral[];
}

// Espaçamento extra (px) além da altura do header sticky, para o
// título da pastoral não ficar colado na borda inferior do header.
const SCROLL_EXTRA_GAP = 16;

/**
 * Client component: precisa rodar no navegador para busca, ordenação e
 * para fazer o scroll suave até cada pastoral quando o item do menu
 * lateral é clicado, considerando a altura do header sticky (senão o
 * título fica escondido atrás dele).
 */
export default function PastoraisLayout({ pastorais }: PastoraisLayoutProps) {
  const [search, setSearch] = useState("");

  const sortedPastorais = useMemo(
    () =>
      [...pastorais].sort((a, b) =>
        a.title.localeCompare(b.title, "pt-BR", { sensitivity: "base" })
      ),
    [pastorais]
  );

  const filteredSorted = useMemo(() => {
    const term = normalizeSearchText(search.trim());
    if (!term) return sortedPastorais;
    return sortedPastorais.filter((pastoral) =>
      normalizeSearchText(pastoral.title).includes(term)
    );
  }, [sortedPastorais, search]);

  const handleNavClick = (event: React.MouseEvent<HTMLAnchorElement>, id: string, title: string) => {
    event.preventDefault();
    trackEvent("pastoral_click", { pastoralId: id, pastoral: title });
    const target = document.getElementById(id);
    if (!target) return;

    const header = document.getElementById("site-header");
    const headerHeight = header?.getBoundingClientRect().height ?? 0;
    const targetTop = target.getBoundingClientRect().top + window.scrollY;

    window.scrollTo({
      top: targetTop - headerHeight - SCROLL_EXTRA_GAP,
      behavior: "smooth",
    });
    history.replaceState(null, "", `#${id}`);
  };

  return (
    <div className={styles.layout}>
      <nav className={styles.sidebar} aria-label="Lista de pastorais">
        <h2 className={styles.sidebarTitle}>Pastorais</h2>
        <input
          type="search"
          placeholder="Buscar pastoral..."
          className={styles.sidebarSearch}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="Buscar pastoral"
        />
        <ul className={styles.sidebarList}>
          {filteredSorted.map((pastoral) => (
            <li key={pastoral.id}>
              <a
                href={`#${pastoral.id}`}
                className={styles.sidebarLink}
                onClick={(event) => handleNavClick(event, pastoral.id, pastoral.title)}
              >
                {pastoral.title}
              </a>
            </li>
          ))}
          {filteredSorted.length === 0 && (
            <li className={styles.sidebarEmpty}>Nenhuma pastoral encontrada.</li>
          )}
        </ul>
      </nav>
      <div className={styles.content}>
        {sortedPastorais.map((pastoral, index) => (
          <div key={pastoral.id} id={pastoral.id} className={styles.anchor}>
            <PastoralCard pastoral={pastoral} index={index} />
          </div>
        ))}
      </div>
    </div>
  );
}
