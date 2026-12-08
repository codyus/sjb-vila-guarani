import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

/**
 * Inicializa o Firebase Admin SDK usando Application Default
 * Credentials (a conta de serviço do próprio Cloud Run em produção,
 * ou `gcloud auth application-default login` em desenvolvimento
 * local). Não precisa de nenhuma chave de serviço em arquivo.
 */
if (getApps().length === 0) {
  initializeApp({
    projectId: process.env.FIREBASE_PROJECT_ID ?? "paroquia-sbj-vila-guarani",
  });
}

export const adminAuth = getAuth();
export const firestore = getFirestore();
