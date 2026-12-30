"use client";

import { confirmPasswordReset, verifyPasswordResetCode } from "firebase/auth";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { getFirebaseAuth } from "@/lib/firebaseClient";
import styles from "../login/login.module.css";

export const dynamic = "force-dynamic";

type Status = "checking" | "ready" | "invalid" | "done";

function ResetSenhaInner() {
  const params = useSearchParams();
  const router = useRouter();
  const oobCode = params.get("oobCode") ?? "";
  const mode = params.get("mode");

  const [status, setStatus] = useState<Status>("checking");
  const [email, setEmail] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (mode !== "resetPassword" || !oobCode) {
      setStatus("invalid");
      return;
    }
    verifyPasswordResetCode(getFirebaseAuth(), oobCode)
      .then((resolvedEmail) => {
        setEmail(resolvedEmail);
        setStatus("ready");
      })
      .catch(() => setStatus("invalid"));
  }, [mode, oobCode]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("A senha precisa ter pelo menos 8 caracteres.");
      return;
    }
    if (password !== confirm) {
      setError("As senhas não são iguais.");
      return;
    }

    setSubmitting(true);
    try {
      await confirmPasswordReset(getFirebaseAuth(), oobCode, password);
      setStatus("done");
    } catch {
      setError("Não foi possível definir a senha. O link pode ter expirado — peça um novo em \"Esqueci minha senha\".");
    } finally {
      setSubmitting(false);
    }
  };

  if (status === "checking") {
    return (
      <div className={styles.wrapper}>
        <div className={styles.card}>
          <p>Verificando o link…</p>
        </div>
      </div>
    );
  }

  if (status === "invalid") {
    return (
      <div className={styles.wrapper}>
        <div className={styles.card}>
          <h1 className={styles.title}>Link inválido ou expirado</h1>
          <p>Peça um novo link em &quot;Esqueci minha senha&quot; na tela de login.</p>
          <button type="button" className={styles.primaryButton} onClick={() => router.push("/admin/login")}>
            Voltar pro login
          </button>
        </div>
      </div>
    );
  }

  if (status === "done") {
    return (
      <div className={styles.wrapper}>
        <div className={styles.card}>
          <h1 className={styles.title}>Senha definida!</h1>
          <p>Sua senha foi alterada. Já pode entrar com ela.</p>
          <button type="button" className={styles.primaryButton} onClick={() => router.push("/admin/login")}>
            Ir pro login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.card}>
        <h1 className={styles.title}>Defina sua senha</h1>
        {email && <p>Conta: {email}</p>}
        <form onSubmit={handleSubmit} className={styles.form}>
          <label className={styles.label}>
            Nova senha
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              required
              className={styles.input}
              autoFocus
            />
          </label>
          <label className={styles.label}>
            Confirmar nova senha
            <input
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              minLength={8}
              required
              className={styles.input}
            />
          </label>
          {error && <p className={styles.error}>{error}</p>}
          <button type="submit" className={styles.primaryButton} disabled={submitting}>
            Salvar senha
          </button>
        </form>
      </div>
    </div>
  );
}

export default function ResetSenhaPage() {
  return (
    <Suspense fallback={<div className={styles.wrapper}><div className={styles.card}><p>Carregando…</p></div></div>}>
      <ResetSenhaInner />
    </Suspense>
  );
}
