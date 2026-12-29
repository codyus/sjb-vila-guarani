/** Tipos compartilhados entre a tela de admin do hero e o editor de CTAs. */
export interface HomeHeroCtaDraft {
  label: string;
  href: string;
  order: number;
  hidden: boolean;
}

export interface HomeHeroDraft {
  title: string;
  subtitle: string;
  summary: string;
  featured: boolean;
  ctas: HomeHeroCtaDraft[];
  updatedAt?: string;
  updatedBy?: string;
}
