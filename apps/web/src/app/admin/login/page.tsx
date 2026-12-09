"use client";

import { FirebaseError } from "firebase/app";
import { signInWithEmailAndPassword, signInWithPopup, signOut } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createGoogleProvider, getFirebaseAuth } from "@/lib/firebaseClient";
import { useAdminAuth } from "../AdminAuthContext";
import styles from "./login.module.css";

export const dynamic = "force-dynamic";


export default function AdminLoginPage() {
  const { user, loading, isSuperAdmin } = useAdminAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user && isSuperAdmin === true) {
      router.replace("/admin");
    }
  }, [loading, user, isSuperAdmin, router]);

  const handleGoogleLogin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await signInWithPopup(getFirebaseAuth(), createGoogleProvider());
    } catch (err) {
      const code = err instanceof FirebaseError ? err.code : undefined;
      console.error("Erro no login com Google:", err);

      if (code === "auth/popup-blocked" || code === "auth/cancelled-popup-request") {
        setError("O navegador bloqueou a janela de login. Permita pop-ups para este site e tente novamente.");
      } else if (code === "auth/unauthorized-domain") {
        setError("Este domínio não está autorizado para login com Google. Contate o suporte.");
      } else if (code === "auth/popup-closed-by-user") {
        setError(null);
      } else {
        setError("Não foi possível entrar com o Google. Tente novamente.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signInWithEmailAndPassword(getFirebaseAuth(), email, password);
    } catch {
      setError("E-mail ou senha inválidos.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className={styles.wrapper}>Carregando…</div>;
  }

  if (user && isSuperAdmin === false) {
    return (
      <div className={styles.wrapper}>
        <div className={styles.card}>
          <h1 className={styles.title}>Acesso restrito</h1>
          <p>
            O e-mail {user.email} está autenticado, mas não tem permissão de
            superadministrador para acessar o painel.
          </p>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => signOut(getFirebaseAuth())}
          >
            Sair e usar outra conta
          </button>
        </div>
      </div>
    );
  }

  if (user && isSuperAdmin === true) {
    return <div className={styles.wrapper}>Redirecionando…</div>;
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.card}>
        <h1 className={styles.title}>Entrar no painel administrativo</h1>

        <button
          type="button"
          className={styles.googleButton}
          onClick={handleGoogleLogin}
          disabled={submitting}
        >
          Entrar com Google
        </button>

        <div className={styles.divider}>ou</div>

        <form onSubmit={handleEmailLogin} className={styles.form}>
          <label className={styles.label}>
            E-mail
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              className={styles.input}
            />
          </label>
          <label className={styles.label}>
            Senha
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              className={styles.input}
            />
          </label>
          {error && <p className={styles.error}>{error}</p>}
          <button type="submit" className={styles.primaryButton} disabled={submitting}>
            Entrar
          </button>
        </form>
      </div>
    </div>
  );
}
