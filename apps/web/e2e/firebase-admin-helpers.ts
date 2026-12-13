/**
 * Helpers de setup/teardown para o teste E2E admin -> cliente.
 *
 * Usa a REST API do Identity Toolkit (Firebase Auth) e do Firestore
 * diretamente, autenticando com um access token de uma service account do
 * Firebase Admin (via `gcloud auth print-access-token`), para criar/remover
 * um usuário admin de teste sem precisar instalar o firebase-admin SDK nem
 * guardar uma chave de service account em arquivo.
 */
import { execSync } from "node:child_process";

export interface TestAdminUser {
  email: string;
  password: string;
  localId: string;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Variável de ambiente ${name} não definida — veja apps/web/e2e/README.md`
    );
  }
  return value;
}

function getServiceAccountToken(): string {
  const account = requireEnv("E2E_FIREBASE_SA_ACCOUNT");
  const cmd = `gcloud auth print-access-token --account=${account}`;
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return execSync(cmd, { encoding: "utf-8" }).trim();
    } catch (err) {
      lastErr = err;
      console.error(`gcloud auth print-access-token falhou (tentativa ${attempt}/3):`, err);
    }
  }
  throw lastErr;
}

async function identityToolkit<T>(
  path: string,
  body: Record<string, unknown>,
  opts: { useApiKey?: boolean } = {}
): Promise<T> {
  const projectId = requireEnv("E2E_FIREBASE_PROJECT_ID");
  const useApiKey = opts.useApiKey ?? false;
  const url = useApiKey
    ? `https://identitytoolkit.googleapis.com/v1/${path}?key=${requireEnv(
        "E2E_FIREBASE_API_KEY"
      )}`
    : `https://identitytoolkit.googleapis.com/v1/projects/${projectId}/${path}`;

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (!useApiKey) {
    headers.Authorization = `Bearer ${getServiceAccountToken()}`;
  }

  const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(`Identity Toolkit ${path} falhou: ${JSON.stringify(json)}`);
  }
  return json as T;
}

async function firestore(
  method: "PATCH" | "DELETE",
  path: string,
  body?: Record<string, unknown>
): Promise<void> {
  const projectId = requireEnv("E2E_FIREBASE_PROJECT_ID");
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${path}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${getServiceAccountToken()}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Firestore ${method} ${path} falhou: ${await res.text()}`);
  }
}

/** Cria um usuário de teste + concede role "admin" em superadmins/{email}. */
export async function createTestAdmin(): Promise<TestAdminUser> {
  const email = `e2e-test-${Date.now()}@sjbvilaguarani-test.local`;
  const password = `E2e${Math.random().toString(36).slice(2)}${Date.now()}!`;

  const signUp = await identityToolkit<{ localId: string }>(
    "accounts:signUp",
    { email, password, returnSecureToken: true },
    { useApiKey: true }
  );

  await firestore("PATCH", `superadmins/${email}`, {
    fields: {
      role: { stringValue: "admin" },
      note: { stringValue: "usuario de teste e2e - criado automaticamente" },
    },
  });

  return { email, password, localId: signUp.localId };
}

/** Remove o usuário de teste e o documento de permissão associado. */
export async function deleteTestAdmin(user: TestAdminUser): Promise<void> {
  await firestore("DELETE", `superadmins/${user.email}`);
  await identityToolkit("accounts:delete", { localId: user.localId });
}

/** Remove os documentos de uma notícia de teste criada via CMS (best-effort). */
export async function deleteTestPost(docId: string): Promise<void> {
  await firestore("DELETE", `customPosts/${docId}`);
  await firestore("DELETE", `postMeta/custom-${docId}`);
  await firestore("DELETE", `postContent/custom-${docId}`);
}
