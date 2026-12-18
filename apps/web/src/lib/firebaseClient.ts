"use client";

import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, type Auth } from "firebase/auth";
import { getPerformance, type FirebasePerformance } from "firebase/performance";

/**
 * Config pública do Firebase (apiKey aqui NÃO é segredo — é o
 * identificador do projeto usado pelo client SDK, protegido pelas
 * Authorized Domains do Firebase Auth e pelas regras do Firestore,
 * não por estar oculto). Valores injetados via env no build.
 *
 * A inicialização é LAZY (só roda quando algo pedir `getFirebaseAuth()`
 * dentro do navegador) porque o Next.js executa o módulo também
 * durante a geração estática no build, onde as env vars de runtime do
 * App Hosting ainda não existem — inicializar no top-level quebrava o
 * build com "auth/invalid-api-key".
 */
function getFirebaseApp(): FirebaseApp {
  const existing = getApps();
  if (existing.length > 0) return existing[0];

  return initializeApp({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain:
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "paroquia-sbj-vila-guarani.firebaseapp.com",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "paroquia-sbj-vila-guarani",
    appId:
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "1:451336205960:web:5a8e1a6c64101d0aa9113d",
  });
}

let cachedAuth: Auth | null = null;

export function getFirebaseAuth(): Auth {
  if (!cachedAuth) {
    cachedAuth = getAuth(getFirebaseApp());
  }
  return cachedAuth;
}

export function createGoogleProvider(): GoogleAuthProvider {
  return new GoogleAuthProvider();
}

let cachedPerformance: FirebasePerformance | null = null;

/**
 * Inicializa o Firebase Performance Monitoring reaproveitando a mesma
 * app do `getFirebaseApp()` acima (sem duplicar config). Estritamente
 * client-side: `getPerformance()` depende de APIs do navegador (window,
 * PerformanceObserver) que não existem durante SSR/build do Next.js, e
 * chamá-la no servidor quebraria a geração estática. Por isso o guard
 * de `typeof window` e o cache para não inicializar mais de uma vez.
 */
export function getFirebasePerformance(): FirebasePerformance | null {
  if (typeof window === "undefined") return null;
  if (!cachedPerformance) {
    try {
      cachedPerformance = getPerformance(getFirebaseApp());
    } catch (error) {
      // Nunca deixar uma falha de SDK secundário (Performance/Installations)
      // derrubar a aplicação inteira. Loga e segue sem instrumentação.
      console.error("Falha ao inicializar Firebase Performance Monitoring:", error);
      return null;
    }
  }
  return cachedPerformance;
}
