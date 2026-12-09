"use client";

import { signOut } from "firebase/auth";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { getFirebaseAuth } from "@/lib/firebaseClient";
import { useAdminAuth } from "./AdminAuthContext";
import loginStyles from "./login/login.module.css";
import styles from "./admin-home.module.css";

export const dynamic = "force-dynamic";


/**
 * Shell do painel administrativo: redireciona para /admin/login quando
 * não há usuário logado ou quando o e-mail não é superadmin. Lista os
 * módulos de gestão de conteúdo disponíveis.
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
    <div className={loginStyles.wrapper}>
      <div className={loginStyles.card}>
        <h1 className={loginStyles.title}>Painel administrativo</h1>
        <p>Olá, {user.email}. Acesso de administrador confirmado.</p>
        <p className={styles.hint}>Módulos de gestão de conteúdo disponíveis:</p>
        <div className={styles.modules}>
          <Link href="/admin/noticias" className={styles.moduleLink}>
            Notícias — conteúdo e relacionadas
          </Link>
          <Link href="/admin/home-hero" className={styles.moduleLink}>
            Hero da home
          </Link>
          <Link href="/admin/home-banners" className={styles.moduleLink}>
            Banners da home
          </Link>
          <Link href="/admin/pastorais" className={styles.moduleLink}>
            Pastorais
          </Link>
        </div>
        <button
          type="button"
          className={loginStyles.secondaryButton}
          onClick={() => signOut(getFirebaseAuth())}
        >
          Sair
        </button>
      </div>
    </div>
  );
}
