"use client";

import type { EditingPresenceEntry } from "@/hooks/useEditingPresence";
import styles from "./EditingPresenceBanner.module.css";

/** Aviso de edição simultânea: "<quem> está editando isso agora." */
export default function EditingPresenceBanner({ others }: { others: EditingPresenceEntry[] }) {
  if (others.length === 0) return null;

  const names = others.map((entry) => entry.by).join(", ");
  const verb = others.length === 1 ? "está editando" : "estão editando";

  return (
    <div className={styles.banner} role="status">
      <span className={styles.icon} aria-hidden="true">
        ✎
      </span>
      <span>
        <strong>{names}</strong> {verb} isso agora. Suas alterações podem conflitar.
      </span>
    </div>
  );
}
