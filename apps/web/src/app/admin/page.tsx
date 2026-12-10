"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "./AdminAuthContext";
import loginStyles from "./login/login.module.css";
import styles from "./admin-home.module.css";

export const dynamic = "force-dynamic";
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";
type NavigationStats = { activeUsers: number; sessions: number; screenPageViews: number; rangeDays: number };
type DashboardStats = { lastPostAt: string | null; daysSinceLastPost: number | null; pastoraisCount: number; pastoraisVisibleCount: number; homeImagesCount: number; carouselImagesCount: number; errorsLast30Days: number | null; navigationStats: NavigationStats | null };
const number = (value: number) => new Intl.NumberFormat("pt-BR").format(value);
const date = (value: string | null) => value ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" }).format(new Date(value)) : "Nenhuma notícia encontrada";

export default function AdminHomePage() {
  const { user, loading, isAdmin, isSuperAdmin } = useAdminAuth();
  const router = useRouter();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (!loading && (!user || isAdmin === false)) router.replace("/admin/login"); }, [loading, user, isAdmin, router]);
  useEffect(() => {
    if (!user || isAdmin !== true) return;
    let cancelled = false;
    async function load() {
      try {
        const token = await user!.getIdToken();
        const response = await fetch(`${API_URL}/api/admin/dashboard-stats`, { headers: { Authorization: `Bearer ${token}` } });
        if (!response.ok) throw new Error("Falha ao carregar os indicadores");
        if (!cancelled) setStats((await response.json()) as DashboardStats);
      } catch { if (!cancelled) setError("Não foi possível carregar os indicadores agora."); }
    }
    void load();
    return () => { cancelled = true; };
  }, [user, isAdmin]);
  if (loading || !user || isAdmin !== true) return <div className={loginStyles.wrapper}>Carregando…</div>;
  return <div className={styles.wrapper}>
    <div className={styles.headingRow}><div><p className={styles.eyebrow}>Visão geral</p><h1 className={styles.title}>Painel administrativo</h1><p className={styles.subtitle}>Indicadores atuais do conteúdo e da navegação do site.</p></div><span className={styles.updated}>Atualizado ao abrir esta tela</span></div>
    {error && <p className={styles.error}>{error}</p>}
    {!stats && !error && <div className={styles.loading}>Carregando indicadores…</div>}
    {stats && <><section className={styles.grid} aria-label="Indicadores principais">
      <article className={styles.card}><span className={styles.cardLabel}>Última notícia</span><strong className={styles.cardValue}>{stats.daysSinceLastPost === null ? "—" : `${stats.daysSinceLastPost}d`}</strong><span className={styles.cardHint}>{date(stats.lastPostAt)}</span></article>
      <article className={styles.card}><span className={styles.cardLabel}>Pastorais</span><strong className={styles.cardValue}>{number(stats.pastoraisCount)}</strong><span className={styles.cardHint}>{number(stats.pastoraisVisibleCount)} visíveis no site</span></article>
      <article className={styles.card}><span className={styles.cardLabel}>Imagens da home</span><strong className={styles.cardValue}>{number(stats.homeImagesCount)}</strong><span className={styles.cardHint}>{number(stats.carouselImagesCount)} em carrosséis</span></article>
      {isSuperAdmin && <article className={`${styles.card} ${stats.errorsLast30Days ? styles.cardAlert : ""}`}><span className={styles.cardLabel}>Erros nos últimos 30 dias</span><strong className={styles.cardValue}>{stats.errorsLast30Days === null ? "—" : number(stats.errorsLast30Days)}</strong><Link className={styles.cardLink} href="/admin/logs">Abrir tela de logs →</Link></article>}
    </section><section className={styles.section}><div className={styles.sectionHeader}><div><p className={styles.eyebrow}>Navegação</p><h2 className={styles.sectionTitle}>Uso do site</h2></div><span className={styles.period}>Últimos 30 dias</span></div>
      {stats.navigationStats ? <div className={styles.navigationGrid}><div><strong>{number(stats.navigationStats.activeUsers)}</strong><span>usuários ativos</span></div><div><strong>{number(stats.navigationStats.sessions)}</strong><span>sessões</span></div><div><strong>{number(stats.navigationStats.screenPageViews)}</strong><span>visualizações de página</span></div></div> : <p className={styles.emptyState}>Google Analytics ainda não está acessível para a conta do servidor. Adicione a service account como Viewer na propriedade GA4 para ativar estes dados.</p>}
    </section></>}
  </div>;
}

