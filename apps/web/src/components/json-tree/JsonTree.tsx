"use client";

import styles from "./json-tree.module.css";

interface JsonTreeProps {
  value: unknown;
  /** Nome do nó raiz (ex.: "antes", "depois"). Omitido para a raiz sem rótulo. */
  label?: string;
  /** Profundidade inicial em que os nós ficam abertos (default: 1). */
  defaultOpenDepth?: number;
  depth?: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatPrimitive(value: unknown): string {
  if (value === null) return "null";
  if (value === undefined) return "—";
  if (typeof value === "string") return value === "" ? '""' : value;
  return String(value);
}

/**
 * Visualizador de JSON em árvore, recolhível por nó — usado na tela de
 * logs administrativos (ver admin/logs/page.tsx) para o "antes"/"depois"
 * de cada ação, no lugar de um JSON.stringify cru e sem estrutura
 * (ilegível, segundo feedback do Alexandre em 29/12/2026: "essas
 * árvores deveriam ter algum facilitador pra gente poder ler melhor").
 * Objetos e arrays viram <details> recolhíveis; valores primitivos
 * aparecem direto na linha "chave: valor".
 */
export default function JsonTree({ value, label, defaultOpenDepth = 1, depth = 0 }: JsonTreeProps) {
  if (value === null || value === undefined || typeof value !== "object") {
    return (
      <div className={styles.leaf}>
        {label !== undefined && <span className={styles.key}>{label}:</span>}
        <span className={styles.value}>{formatPrimitive(value)}</span>
      </div>
    );
  }

  const entries: Array<readonly [string, unknown]> = isPlainObject(value)
    ? Object.entries(value)
    : (value as unknown[]).map((item, index) => [String(index), item] as const);
  const isEmpty = entries.length === 0;
  const kind = Array.isArray(value) ? "array" : "object";

  if (isEmpty) {
    return (
      <div className={styles.leaf}>
        {label !== undefined && <span className={styles.key}>{label}:</span>}
        <span className={styles.value}>{kind === "array" ? "[ ]" : "{ }"}</span>
      </div>
    );
  }

  return (
    <details className={styles.node} open={depth < defaultOpenDepth}>
      <summary className={styles.summary}>
        {label !== undefined && <span className={styles.key}>{label}</span>}
        <span className={styles.badge}>
          {kind === "array" ? `${entries.length} ${entries.length === 1 ? "item" : "itens"}` : `${entries.length} ${entries.length === 1 ? "campo" : "campos"}`}
        </span>
      </summary>
      <div className={styles.children}>
        {entries.map(([childKey, childValue]) => (
          <JsonTree key={childKey} value={childValue} label={childKey} defaultOpenDepth={defaultOpenDepth} depth={depth + 1} />
        ))}
      </div>
    </details>
  );
}
