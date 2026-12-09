"use client";

import styles from "./home-hero.module.css";
import type { HomeHeroCtaDraft } from "./types";

interface CtaListEditorProps {
  ctas: HomeHeroCtaDraft[];
  onChange: (ctas: HomeHeroCtaDraft[]) => void;
}

/**
 * Lista gerenciável de CTAs do hero: cada item tem texto do botão e
 * link de destino, pode ser movido para cima/baixo (reordena o campo
 * `order`), ocultado/mostrado sem ser removido, ou excluído. Isolado
 * em componente próprio para não amontoar a lógica da tela inteira
 * num arquivo só.
 */
export default function CtaListEditor({ ctas, onChange }: CtaListEditorProps) {
  const sorted = ctas.slice().sort((a, b) => a.order - b.order);

  function updateCta(index: number, patch: Partial<HomeHeroCtaDraft>) {
    const next = sorted.map((cta, i) => (i === index ? { ...cta, ...patch } : cta));
    onChange(next);
  }

  function moveCta(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sorted.length) return;
    const next = sorted.map((cta) => ({ ...cta }));
    const temp = next[index].order;
    next[index].order = next[targetIndex].order;
    next[targetIndex].order = temp;
    onChange(next);
  }

  function removeCta(index: number) {
    onChange(sorted.filter((_, i) => i !== index));
  }

  function addCta() {
    const maxOrder = sorted.reduce((max, cta) => Math.max(max, cta.order), 0);
    onChange([...sorted, { label: "", href: "", order: maxOrder + 1, hidden: false }]);
  }

  return (
    <div className={styles.ctaList}>
      {sorted.length === 0 && <p className={styles.ctaEmpty}>Nenhum botão cadastrado ainda.</p>}

      {sorted.map((cta, index) => (
        <div key={index} className={styles.ctaRow}>
          <div className={styles.ctaFields}>
            <input
              type="text"
              className={styles.ctaInput}
              placeholder="Texto do botão"
              value={cta.label}
              onChange={(e) => updateCta(index, { label: e.target.value })}
            />
            <input
              type="text"
              className={styles.ctaInput}
              placeholder="Link de destino (https://... ou /pagina)"
              value={cta.href}
              onChange={(e) => updateCta(index, { href: e.target.value })}
            />
          </div>
          <div className={styles.ctaActions}>
            <button
              type="button"
              className={styles.ctaActionButton}
              onClick={() => moveCta(index, -1)}
              disabled={index === 0}
              aria-label="Mover para cima"
            >
              ↑
            </button>
            <button
              type="button"
              className={styles.ctaActionButton}
              onClick={() => moveCta(index, 1)}
              disabled={index === sorted.length - 1}
              aria-label="Mover para baixo"
            >
              ↓
            </button>
            <label className={styles.ctaHiddenToggle}>
              <input
                type="checkbox"
                checked={!cta.hidden}
                onChange={(e) => updateCta(index, { hidden: !e.target.checked })}
              />
              Visível
            </label>
            <button
              type="button"
              className={styles.ctaRemoveButton}
              onClick={() => removeCta(index)}
            >
              Excluir
            </button>
          </div>
        </div>
      ))}

      <button type="button" className={styles.ctaAddButton} onClick={addCta}>
        + Adicionar botão
      </button>
    </div>
  );
}
