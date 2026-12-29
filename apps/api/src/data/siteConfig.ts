/**
 * Camada de persistência para documentos de configuração do site
 * editáveis pelo admin (ver issue #27 para o porquê de usar Firestore
 * em vez de arquivo local: Cloud Run roda containers efêmeros).
 *
 * Hoje guarda só o hero da home (`siteConfig/homeHero`): título,
 * subtítulo, resumo e uma lista de CTAs (texto + link), cada uma com
 * ordem própria e podendo ser ocultada individualmente sem ser
 * removida da lista.
 */
import { firestore } from "../firebaseAdmin";
import { nowIso } from "../services/optimisticConcurrency";

const COLLECTION = "siteConfig";
const HOME_HERO_DOC_ID = "homeHero";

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
  updatedAt?: string;
  updatedBy?: string;
}

export interface ContactPhone {
  label: string;
  number: string;
  order: number;
  hidden: boolean;
}

export interface SiteContacts {
  phones: ContactPhone[];
  whatsapp: string;
  facebookUrl: string;
  instagramUrl: string;
  updatedAt?: string;
  updatedBy?: string;
}

const CONTACTS_DOC_ID = "contacts";
const ABOUT_PRIESTS_DOC_ID = "sobrePadres";

/** Conteúdo administrável da seção "Sobre os Padres" da home. */
export interface AboutPriests {
  title: string;
  subtitle: string;
  bio: string;
  imageUrl: string;
  updatedAt?: string;
  updatedBy?: string;
}

/**
 * Valores legados mostrados enquanto não houver um override salvo em
 * `siteConfig/sobrePadres`. A imagem é deliberadamente a mídia original
 * já publicada; o admin pode substituí-la por PNG transparente ou outro
 * formato aceito pelo upload, sem conversão no servidor.
 */
export function fallbackAboutPriests(headings: string[], paragraphs: string[]): AboutPriests {
  return {
    title: headings[4] ?? "Sobre os Padres",
    subtitle: headings[5] ?? "",
    bio: paragraphs[2] ?? "",
    imageUrl: "home/padres-sjb.jpg",
  };
}

/** Lê o singleton de Sobre os Padres, se o admin já o tiver salvo. */
export async function getAboutPriests(): Promise<AboutPriests | undefined> {
  const doc = await firestore.collection(COLLECTION).doc(ABOUT_PRIESTS_DOC_ID).get();
  return doc.exists ? (doc.data() as AboutPriests) : undefined;
}

/** Sobrescreve o singleton de Sobre os Padres. */
export async function setAboutPriests(aboutPriests: AboutPriests, updatedBy?: string): Promise<void> {
  await firestore
    .collection(COLLECTION)
    .doc(ABOUT_PRIESTS_DOC_ID)
    .set({ ...aboutPriests, updatedAt: nowIso(), ...(updatedBy ? { updatedBy } : {}) });
}

/** Legacy values shown until an admin saves the singleton override. */
export function fallbackContacts(): SiteContacts {
  return {
    phones: [{ label: "Telefone", number: "(11) 2275-4651", order: 0, hidden: false }],
    whatsapp: "(11) 99166-5132",
    facebookUrl: "https://www.facebook.com/Par%C3%B3quia-S%C3%A3o-João-Batista-da-Vila-Guarani-260455654400210/",
    instagramUrl: "https://www.instagram.com/saojoaobatistavilaguarani/",
  };
}

/** Lê a configuração singleton salva no Firestore, se existir. */
export async function getContacts(): Promise<SiteContacts | undefined> {
  const doc = await firestore.collection(COLLECTION).doc(CONTACTS_DOC_ID).get();
  return doc.exists ? (doc.data() as SiteContacts) : undefined;
}

/** Sobrescreve o documento singleton de contatos. */
export async function setContacts(contacts: SiteContacts, updatedBy?: string): Promise<void> {
  await firestore
    .collection(COLLECTION)
    .doc(CONTACTS_DOC_ID)
    .set({ ...contacts, updatedAt: nowIso(), ...(updatedBy ? { updatedBy } : {}) });
}

/** Lê o documento salvo no Firestore, ou `undefined` se nunca foi criado. */
export async function getHomeHero(): Promise<HomeHero | undefined> {
  const doc = await firestore.collection(COLLECTION).doc(HOME_HERO_DOC_ID).get();
  return doc.exists ? (doc.data() as HomeHero) : undefined;
}

/** Sobrescreve o documento inteiro — a tela de admin edita o hero como um todo. */
export async function setHomeHero(hero: HomeHero, updatedBy?: string): Promise<void> {
  await firestore
    .collection(COLLECTION)
    .doc(HOME_HERO_DOC_ID)
    .set({ ...hero, updatedAt: nowIso(), ...(updatedBy ? { updatedBy } : {}) });
}

/**
 * Hero de fallback quando ainda não existe override salvo no
 * Firestore. `data/extracted.json` não tem um campo `home.hero`
 * literal — usamos os dois primeiros `headings` da home (que hoje
 * alimentam a seção "Nossa paróquia" no front-end) como
 * título/resumo, sem CTA nenhuma por padrão. Usado tanto pelo GET
 * público (/api/home) quanto pela tela de admin, para que o editor
 * abra já populado com o texto atualmente exibido no site.
 */
export function fallbackHomeHero(headings: string[]): HomeHero {
  const [title, summary] = headings;
  return {
    title: title ?? "",
    subtitle: "Paróquia São João Batista — Vila Guarani",
    summary: summary ?? "",
    featured: true,
    ctas: [
      { label: "Ver horários de missa", href: "#horarios", order: 0, hidden: false },
      {
        label: "Falar no WhatsApp",
        href: "https://wa.me/5511991665132",
        order: 1,
        hidden: false,
      },
    ],
  };
}
