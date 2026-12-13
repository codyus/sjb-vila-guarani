/**
 * Tipos compartilhados do front-end, espelhando o formato retornado pela
 * API própria (apps/api). Nenhum campo aqui referencia o domínio antigo.
 */
export interface MenuItem {
  label: string;
  href: string;
}

export interface SocialLink {
  label: string;
  href: string;
  icon: string;
}

export interface MenuData {
  logo: { title: string; subtitle: string };
  topBar: { address: string; phone: string; whatsapp: string };
  items: MenuItem[];
  social: SocialLink[];
}

export interface Banner {
  id: string;
  order: number;
  image: string | null;
}

export interface Carousel {
  id: string;
  title: string;
  subtitle: string;
  images: string[];
}

export interface HorarioMissas {
  title: string;
  schedule: string[];
}

export interface HomeHeroCta {
  label: string;
  href: string;
  order: number;
  hidden: boolean;
}

export interface HomeHero {
  title: string;
  subtitle: string;
  summary: string;
  featured: boolean;
  ctas: HomeHeroCta[];
}

export interface AboutPriests {
  title: string;
  subtitle: string;
  bio: string;
  imageUrl: string;
}

export interface HomeData {
  id: string;
  hero: HomeHero;
  banners: Banner[];
  carousels: Carousel[];
  headings: string[];
  paragraphs: string[];
  sobrePadres: AboutPriests;
  horarioMissas: HorarioMissas;
}

export interface MissaPresencialGroup {
  id: string;
  title: string;
  subtitle: string;
  contentHtml: string;
  order: number;
  hidden: boolean;
}

export interface MissaPresencialData {
  id: string;
  title: string;
  body: string;
  introHtml: string;
  groups: MissaPresencialGroup[];
  images: string[];
}

export interface Pastoral {
  id: string;
  title: string;
  subtitle?: string | null;
  description: string;
  images: string[];
}

export interface Sacramento {
  id: string;
  nome: string;
  slug: string;
  descricao: string;
  requisitos: string[];
}

export interface PostSummary {
  id: string;
  slug: string;
  title: string;
  dateText: string;
  dateRelative: string | null;
  dateISO: string | null;
  excerpt: string;
  summary: string | null;
  image: string | null;
}

export interface PostDetail {
  id: string;
  slug: string;
  title: string;
  dateText: string;
  dateRelative: string | null;
  dateISO: string | null;
  author: string | null;
  contentText: string;
  contentHtml: string;
  images: string[];
  relatedPosts: PostSummary[];
}

/** Resposta da API quando o slug pedido é antigo (o post mudou de slug) — o chamador deve redirecionar para `slug`. */
export interface PostRedirect {
  redirect: true;
  slug: string;
}
