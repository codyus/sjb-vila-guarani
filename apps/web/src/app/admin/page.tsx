"use client";

import { signOut } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { getFirebaseAuth } from "@/lib/firebaseClient";
import { useAdminAuth } from "./AdminAuthContext";
import styles from "./login/login.module.css";

export const dynamic = "force-dynamic";


/**
 * Shell do painel administrativo: redireciona para /admin/login quando
 * não há usuário logado ou quando o e-mail não é superadmin. As telas
 * de gestão de conteúdo (pastorais, notícias, páginas) entram aqui
 * como próximos módulos — por ora é só a confirmação de acesso.
 */
export default function AdminHomePage() {
  const { user, loading, isSuperAdmin } = useAdminAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && (!user || isSuperAdmin === false)) {
      router.replace("/admin/login");
    }
  }, [loading, user, isSuperAdmin, router]);

  if (loading || !user || isSuperAdmin !== true) {
    return <div className={styles.wrapper}>Carregando…</div>;
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.card}>
        <h1 className={styles.title}>Painel administrativo</h1>
        <p>Olá, {user.email}. Acesso de superadministrador confirmado.</p>
        <p style={{ fontSize: 13, color: "#777", marginTop: 12 }}>
          Módulos de gestão de conteúdo (pastorais, notícias, páginas) chegam
          nas próximas entregas.
        </p>
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={() => signOut(getFirebaseAuth())}
        >
          Sair
        </button>
      </div>
    </div>
  );
}
