"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "./AdminAuthContext";
import loginStyles from "./login/login.module.css";
import styles from "./admin-home.module.css";

export const dynamic = "force-dynamic";

/**
 * Página inicial do painel: mensagem de boas-vindas. A navegação entre
 * módulos (Notícias, Hero, Banners, Pastorais) fica no menu lateral
 * fixo renderizado por AdminShell, não precisa ser repetida aqui.
 */
export default function AdminHomePage() {
  const { user, loading, isAdmin } = useAdminAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && (!user || isAdmin === false)) {
      router.replace("/admin/login");
    }
  }, [loading, user, isAdmin, router]);

  if (loading || !user || isAdmin !== true) {
    return <div className={loginStyles.wrapper}>Carregando…</div>;
  }

  return (
    <div className={styles.wrapper}>
      <h1 className={styles.title}>Painel administrativo</h1>
      <p>Olá, {user.email}. Acesso de administrador confirmado.</p>
      <p className={styles.hint}>Use o menu à esquerda para gerenciar o conteúdo do site.</p>
    </div>
  );
}

