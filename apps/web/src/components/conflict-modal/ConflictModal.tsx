"use client";

import styles from "./ConflictModal.module.css";

interface ConflictModalProps {
  /** E-mail de quem salvou a versão mais recente (ou undefined -> "outra pessoa"). */
  updatedBy?: string;
  /** ISO string de quando a versão mais recente foi salva. */
  updatedAt?: string;
  onReload: () => void;
  onCancel: () => void;
}

/**
 * Aviso de conflito ao salvar: outra pessoa já salvou uma versão mais
 * nova desse item desde que o editor atual foi aberto. Oferece
 * recarregar a versão mais recente (descartando o rascunho atual) ou
 * cancelar (deixa o usuário decidir sem salvar).
 */
export default function ConflictModal({ updatedBy, updatedAt, onReload, onCancel }: ConflictModalProps) {
  const who = updatedBy || "outra pessoa";
  const when = updatedAt
    ? new Date(updatedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    : "agora há pouco";

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true">
      <div className={styles.modal}>
        <h3 className={styles.title}>Alguém mais salvou uma alteração</h3>
        <p className={styles.message}>
          {who} salvou uma alteração às {when}. Deseja recarregar a versão mais recente?
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.primaryButton} onClick={onReload}>
            Recarregar versão mais recente
          </button>
          <button type="button" className={styles.secondaryButton} onClick={onCancel}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
