/**
 * Testes de integração rodando contra os emuladores do Firebase
 * (Firestore + Auth) — não usam mocks: o objetivo é validar que o
 * firebase-admin SDK se comporta como o código espera, servindo de
 * baseline antes/depois de um upgrade de versão.
 *
 * Pré-requisito: `firebase emulators:exec` (ver package.json
 * script "test") define FIRESTORE_EMULATOR_HOST e
 * FIREBASE_AUTH_EMULATOR_HOST antes de este arquivo rodar.
 */
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { firestore, adminAuth } from "../src/firebaseAdmin";
import {
  getHomeHero,
  setHomeHero,
  getContacts,
  setContacts,
  getAboutPriests,
  setAboutPriests,
  fallbackHomeHero,
  fallbackContacts,
  fallbackAboutPriests,
} from "../src/data/siteConfig";

describe("siteConfig (Firestore real via emulador)", () => {
  afterAll(async () => {
    await firestore.collection("siteConfig").doc("homeHero").delete();
    await firestore.collection("siteConfig").doc("contacts").delete();
    await firestore.collection("siteConfig").doc("sobrePadres").delete();
  });

  it("getHomeHero retorna undefined quando o doc não existe", async () => {
    const result = await getHomeHero();
    expect(result).toBeUndefined();
  });

  it("setHomeHero + getHomeHero fazem round-trip fiel, incluindo array aninhado de CTAs", async () => {
    const hero = fallbackHomeHero(["Bem-vindos à Paróquia", "Participe da nossa comunidade"]);
    await setHomeHero(hero);

    const saved = await getHomeHero();
    expect(saved).toEqual(hero);
    expect(saved?.ctas).toHaveLength(2);
    expect(saved?.ctas[0]).toEqual({
      label: "Ver horários de missa",
      href: "#horarios",
      order: 0,
      hidden: false,
    });
  });

  it("setHomeHero sobrescreve o documento inteiro (não faz merge parcial)", async () => {
    const first = fallbackHomeHero(["Título 1", "Resumo 1"]);
    await setHomeHero(first);

    const second = { ...first, title: "Título 2", ctas: [] };
    await setHomeHero(second);

    const saved = await getHomeHero();
    expect(saved?.title).toBe("Título 2");
    expect(saved?.ctas).toEqual([]);
  });

  it("contacts: round-trip com estrutura de telefones", async () => {
    const contacts = fallbackContacts();
    await setContacts(contacts);
    const saved = await getContacts();
    expect(saved).toEqual(contacts);
    expect(saved?.phones[0].number).toBe("(11) 2275-4651");
  });

  it("aboutPriests: round-trip simples de string", async () => {
    const about = fallbackAboutPriests(
      ["", "", "", "", "Sobre os Padres", "Nossa comunidade"],
      ["", "", "Texto da bio dos padres."],
    );
    await setAboutPriests(about);
    const saved = await getAboutPriests();
    expect(saved).toEqual(about);
  });
});

describe("Firestore: operações usadas pelos repositórios (batch, where, query)", () => {
  const COLLECTION = "testBatchCollection";

  afterAll(async () => {
    const snap = await firestore.collection(COLLECTION).get();
    const batch = firestore.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  });

  it("batch.set + commit grava múltiplos docs atomicamente", async () => {
    const batch = firestore.batch();
    const ref1 = firestore.collection(COLLECTION).doc("a");
    const ref2 = firestore.collection(COLLECTION).doc("b");
    batch.set(ref1, { order: 1, hidden: false });
    batch.set(ref2, { order: 2, hidden: true });
    await batch.commit();

    const [doc1, doc2] = await Promise.all([ref1.get(), ref2.get()]);
    expect(doc1.data()).toEqual({ order: 1, hidden: false });
    expect(doc2.data()).toEqual({ order: 2, hidden: true });
  });

  it("where + orderBy funcionam como esperado pelas queries do admin", async () => {
    const snap = await firestore
      .collection(COLLECTION)
      .where("hidden", "==", false)
      .orderBy("order")
      .get();
    expect(snap.docs.map((d) => d.id)).toEqual(["a"]);
  });
});

describe("Auth: verifyIdToken + lookup de role em superadmins (fluxo real do middleware)", () => {
  const EMAIL = "teste.upgrade@sjb-vila-guarani.test";
  let idToken: string;

  beforeAll(async () => {
    const user = await adminAuth.createUser({ email: EMAIL, emailVerified: true });
    const customToken = await adminAuth.createCustomToken(user.uid);

    // Troca o custom token por um ID token real via REST do emulador —
    // é exatamente o que o cliente (frontend) faz em produção.
    const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
    const resp = await fetch(
      `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=fake-api-key`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: customToken, returnSecureToken: true }),
      },
    );
    const json = (await resp.json()) as { idToken: string };
    idToken = json.idToken;

    await firestore.collection("superadmins").doc(EMAIL).set({ role: "admin" });
  });

  afterAll(async () => {
    await firestore.collection("superadmins").doc(EMAIL).delete();
  });

  it("verifyIdToken decodifica um ID token real emitido pelo Auth emulator", async () => {
    const decoded = await adminAuth.verifyIdToken(idToken);
    expect(decoded.email).toBe(EMAIL);
    expect(decoded.uid).toBeTruthy();
  });

  it("verifyIdToken rejeita token inválido", async () => {
    await expect(adminAuth.verifyIdToken("token-invalido-qualquer")).rejects.toThrow();
  });

  it("fluxo completo do requireAuth: decodifica token + resolve role=admin do Firestore", async () => {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const adminDoc = await firestore.collection("superadmins").doc(decoded.email as string).get();
    expect(adminDoc.exists).toBe(true);
    expect(adminDoc.data()?.role).toBe("admin");
  });
});
