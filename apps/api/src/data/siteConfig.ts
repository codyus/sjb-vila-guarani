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
}

/** Lê o documento salvo no Firestore, ou `undefined` se nunca foi criado. */
export async function getHomeHero(): Promise<HomeHero | undefined> {
  const doc = await firestore.collection(COLLECTION).doc(HOME_HERO_DOC_ID).get();
  return doc.exists ? (doc.data() as HomeHero) : undefined;
}

/** Sobrescreve o documento inteiro — a tela de admin edita o hero como um todo. */
export async function setHomeHero(hero: HomeHero): Promise<void> {
  await firestore.collection(COLLECTION).doc(HOME_HERO_DOC_ID).set(hero);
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
