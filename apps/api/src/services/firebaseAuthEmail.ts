/**
 * Envio de e-mails de autenticação (reset de senha) usando o serviço
 * de e-mail do próprio Firebase — sem precisar de SMTP/SendGrid
 * próprio. O Admin SDK (`firebase-admin/auth`) consegue *gerar* o link
 * de reset (`generatePasswordResetLink`), mas não envia o e-mail; quem
 * envia é a API REST do Identity Toolkit (o mesmo endpoint que o SDK
 * cliente chama por trás de `sendPasswordResetEmail`).
 *
 * Por isso aqui usamos `accounts:sendOobCode` diretamente, com
 * `canHandleCodeInApp: true` para o link da mensagem apontar pra
 * própria tela `/admin/reset-senha` do site (em vez da página genérica
 * do Firebase), igual ao `actionCodeSettings` usado no cliente.
 *
 * Precisa da env var FIREBASE_WEB_API_KEY (a mesma "Web API Key" do
 * projeto, já pública no bundle do frontend como
 * NEXT_PUBLIC_FIREBASE_API_KEY — não é um segredo novo, só precisa
 * estar configurada também no serviço da API).
 */

const IDENTITY_TOOLKIT_URL = "https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode";

export class FirebaseEmailConfigError extends Error {}

function resetContinueUrl(): string {
  const origin = process.env.WEB_ORIGIN ?? "http://localhost:3000";
  return `${origin.replace(/\/$/, "")}/admin/reset-senha`;
}

/**
 * Dispara o e-mail de "defina sua senha" (mesmo fluxo de reset de
 * senha do Firebase) para o e-mail informado. Usado tanto no
 * "esqueci minha senha" quanto logo após criar um usuário novo (que
 * nasce com uma senha aleatória que ninguém sabe — a pessoa só
 * consegue entrar definindo a própria senha por este link).
 */
export async function sendFirebasePasswordResetEmail(email: string): Promise<void> {
  const apiKey = process.env.FIREBASE_WEB_API_KEY;
  if (!apiKey) {
    throw new FirebaseEmailConfigError(
      "FIREBASE_WEB_API_KEY não configurada no serviço da API — não é possível enviar e-mails de autenticação.",
    );
  }

  const response = await fetch(`${IDENTITY_TOOLKIT_URL}?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requestType: "PASSWORD_RESET",
      email,
      continueUrl: resetContinueUrl(),
      canHandleCodeInApp: true,
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Falha ao enviar e-mail de autenticação pro Firebase (${response.status}): ${body}`);
  }
}
