/** Conteúdo editável da página pública de Missa Presencial. */
import { firestore } from "../firebaseAdmin";
import { getHome, getMissaPresencial as getExtractedMissa } from "./repository";
import { plainTextToPostHtml } from "../services/postHtml";
import { nowIso } from "../services/optimisticConcurrency";

const COLLECTION = "siteConfig";
const DOCUMENT_ID = "missaPresencial";

export interface MissaPresencialGroup {
  id: string;
  title: string;
  subtitle: string;
  contentHtml: string;
  order: number;
  hidden: boolean;
}

export interface MissaPresencialConfig {
  id: string;
  title: string;
  introHtml: string;
  groups: MissaPresencialGroup[];
  updatedAt?: string;
  updatedBy?: string;
}

export function fallbackMissaPresencial(): MissaPresencialConfig {
  const extracted = getExtractedMissa();
  const home = getHome();
  const schedule = home.horarioMissas?.schedule ?? [];

  return {
    id: extracted.id,
    title: extracted.title,
    introHtml: plainTextToPostHtml(extracted.body),
    groups: [
      {
        id: "horarios-das-missas",
        title: home.horarioMissas?.title ?? "Horários das missas",
        subtitle: "",
        contentHtml: plainTextToPostHtml(schedule.join("\n")),
        order: 0,
        hidden: false,
      },
    ],
  };
}

export async function getMissaPresencialConfig(): Promise<MissaPresencialConfig> {
  try {
    const doc = await firestore.collection(COLLECTION).doc(DOCUMENT_ID).get();
    return doc.exists ? (doc.data() as MissaPresencialConfig) : fallbackMissaPresencial();
  } catch (error) {
    console.error("Falha ao ler configuração de missa presencial; usando conteúdo legado:", error);
    return fallbackMissaPresencial();
  }
}

export async function setMissaPresencialConfig(config: MissaPresencialConfig, updatedBy?: string): Promise<void> {
  await firestore
    .collection(COLLECTION)
    .doc(DOCUMENT_ID)
    .set({ ...config, updatedAt: nowIso(), ...(updatedBy ? { updatedBy } : {}) });
}
