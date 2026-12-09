/**
 * Mapeia os campos genéricos (headings/paragraphs) extraídos da home do
 * site original para um modelo de conteúdo estruturado e estável, usado
 * pelos componentes de seção da home.
 */
import type { HomeData } from "./types";

export interface ParishIntroContent {
  title: string;
  text: string;
}

export interface GalleryContent {
  title: string;
  eventDates: string[];
}

export interface PriestsContent {
  title: string;
  subtitle: string;
  bio: string;
}

export interface FooterContent {
  copyright: string;
}

export interface HomeContent {
  intro: ParishIntroContent;
  gallery: GalleryContent;
  priests: PriestsContent;
  footer: FooterContent;
}

export function mapHomeContent(home: HomeData): HomeContent {
  const [
    introTitle,
    introText,
    galleryTitle,
    ,
    priestsTitle,
    priestsNames,
  ] = home.headings;

  const [eventDate1, eventDate2, priestsBio, copyright] = home.paragraphs;

  return {
    intro: {
      title: introTitle ?? "Nossa paróquia",
      text: introText ?? "",
    },
    gallery: {
      title: galleryTitle ?? "Galeria de fotos",
      eventDates: [eventDate1, eventDate2].filter(Boolean) as string[],
    },
    priests: home.sobrePadres ?? {
      title: priestsTitle ?? "Sobre os Padres",
      subtitle: priestsNames ?? "",
      bio: priestsBio ?? "",
    },
    footer: {
      copyright: copyright ?? "",
    },
  };
}
