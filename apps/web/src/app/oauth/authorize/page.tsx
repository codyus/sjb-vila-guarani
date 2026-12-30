"use client";

/**
 * Tela de consentimento OAuth para o servidor MCP administrativo
 * (/mcp/admin em apps/api). É aqui que o Claude/ChatGPT manda o
 * navegador quando o usuário clica "Conectar" — depois do login
 * (reaproveita o Firebase Auth já usado no resto do admin), o usuário
 * vê exatamente qual client está pedindo acesso e com qual conta, e
 * decide autorizar ou não. Sem autorização explícita, nenhum code é
 * emitido.
 */
import { FirebaseError } from "firebase/app";
import { signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { createGoogleProvider, getFirebaseAuth } from "@/lib/firebaseClient";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import { useAdminAuth } from "../../admin/AdminAuthContext";
import styles from "./authorize.module.css";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

function AuthorizeContent() {
  const { user, loading, isAdmin } = useAdminAuth();
  const params = useSearchParams();

  const clientId = params.get("client_id") ?? "";
  const redirectUri = params.get("redirect_uri") ?? "";
  const codeChallenge = params.get("code_challenge") ?? "";
  const codeChallengeMethod = params.get("code_challenge_method") ?? "";
  const state = params.get("state") ?? "";
  const responseType = params.get("response_type") ?? "";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const paramsOk =
    responseType === "code" && clientId && redirectUri && codeChallengeMethod === "S256" && codeChallenge;

  if (!paramsOk) {
    return (
      <div className={styles.card}>
        <h1 className={styles.title}>Pedido de conexão inválido</h1>
        <p>
          O link que te trouxe aqui está incompleto ou malformado. Peça pro aplicativo (Claude, ChatGPT etc.)
          iniciar a conexão de novo.
        </p>
      </div>
    );
  }

  const redirectWithError = (errorCode: string) => {
    const url = new URL(redirectUri);
    url.searchParams.set("error", errorCode);
    if (state) url.searchParams.set("state", state);
    window.location.href = url.toString();
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await signInWithPopup(getFirebaseAuth(), createGoogleProvider());
    } catch (err) {
      const code = err instanceof FirebaseError ? err.code : undefined;
      if (code !== "auth/popup-closed-by-user") {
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

  const handleAuthorize = async () => {
    if (!user) return;
    setError(null);
    setSubmitting(true);
    try {
      const token = await user.getIdToken();
      const response = await fetch(`${API_URL}/api/oauth/authorize/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          client_id: clientId,
          redirect_uri: redirectUri,
          code_challenge: codeChallenge,
          code_challenge_method: codeChallengeMethod,
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setError(data.error_description ?? "Não foi possível autorizar a conexão.");
        setSubmitting(false);
        return;
      }
      const { code } = (await response.json()) as { code: string };
      const url = new URL(redirectUri);
      url.searchParams.set("code", code);
      if (state) url.searchParams.set("state", state);
      window.location.href = url.toString();
    } catch {
      setError("Falha de rede ao autorizar. Tente novamente.");
      setSubmitting(false);
    }
  };

  if (loading) {
    return <AdminPageSkeleton showHeading={false} rows={3} />;
  }

  if (user && isAdmin === false) {
    return (
      <div className={styles.card}>
        <h1 className={styles.title}>Acesso restrito</h1>
        <p>
          O e-mail {user.email} está autenticado, mas não tem permissão de administrador — não é possível
          conectar este aplicativo ao painel.
        </p>
        <button type="button" className={styles.secondaryButton} onClick={() => redirectWithError("access_denied")}>
          Voltar
        </button>
      </div>
    );
  }

  if (user && isAdmin === true) {
    return (
      <div className={styles.card}>
        <h1 className={styles.title}>Conectar ao painel administrativo</h1>
        <p className={styles.description}>
          Um aplicativo externo está pedindo permissão para operar o painel administrativo da Paróquia São
          João Batista da Vila Guarani <strong>em nome de {user.email}</strong>. Ele vai poder abrir, responder
          e encerrar chamados internos (de acordo com seu papel de acesso).
        </p>
        <p className={styles.description}>
          Você pode revogar esse acesso a qualquer momento na tela <strong>Conexões MCP</strong> do admin.
        </p>
        {error && <p className={styles.error}>{error}</p>}
        <div className={styles.actions}>
          <button type="button" className={styles.secondaryButton} disabled={submitting} onClick={() => redirectWithError("access_denied")}>
            Cancelar
          </button>
          <button type="button" className={styles.primaryButton} disabled={submitting} onClick={handleAuthorize}>
            Autorizar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.card}>
      <h1 className={styles.title}>Entrar para autorizar a conexão</h1>
      <button type="button" className={styles.googleButton} onClick={handleGoogleLogin} disabled={submitting}>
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
  );
}

export default function OAuthAuthorizePage() {
  return (
    <div className={styles.wrapper}>
      <Suspense fallback={<AdminPageSkeleton showHeading={false} rows={3} />}>
        <AuthorizeContent />
      </Suspense>
    </div>
  );
}
