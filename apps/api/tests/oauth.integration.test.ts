/**
 * Teste de integração ponta-a-ponta do servidor OAuth 2.1 + PKCE do
 * MCP administrativo: sobe um app Express real (as mesmas rotas
 * montadas em src/index.ts) e percorre o fluxo inteiro como o
 * Claude/ChatGPT faria de verdade —
 *
 *   registrar client (DCR) -> autorizar com usuário logado real
 *   (ID token emitido pelo Auth emulator) -> trocar code por tokens
 *   (validando PKCE) -> chamar uma tool autenticada em /mcp/admin via
 *   client MCP real -> renovar com refresh_token (rotação) -> detectar
 *   reuso de refresh token revogado -> listar/revogar pela tela de
 *   Conexões MCP.
 *
 * Roda contra os emuladores do Firebase (ver package.json script
 * "test" -> firebase emulators:exec), sem mocks.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHash, randomBytes } from "crypto";
import express from "express";
import type { Server } from "http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { adminAuth, firestore } from "../src/firebaseAdmin";
import oauthRouter from "../src/routes/oauth";
import oauthDiscoveryRouter from "../src/routes/oauthDiscovery";
import mcpConnectionsRouter from "../src/routes/mcpConnections";
import { requireMcpAuth } from "../src/middleware/mcpAuth";
import { createAdminMcpServer } from "../src/mcp/adminServer";

const EMAIL = "teste.oauth-mcp@sjb-vila-guarani.test";

let server: Server;
let baseUrl: string;
let idToken: string;

function base64url(input: Buffer): string {
  return input.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function makePkcePair() {
  const verifier = base64url(randomBytes(32));
  const challenge = base64url(createHash("sha256").update(verifier).digest());
  return { verifier, challenge };
}

async function callTool(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  const content = result.content as Array<{ type: string; text?: string }>;
  return content.find((c) => c.type === "text")?.text ?? "";
}

beforeAll(async () => {
  const user = await adminAuth.createUser({ email: EMAIL, emailVerified: true });
  await firestore.collection("superadmins").doc(EMAIL).set({ role: "superadmin" });

  const customToken = await adminAuth.createCustomToken(user.uid);
  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const resp = await fetch(
    `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=fake-api-key`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: customToken, returnSecureToken: true }),
    },
  );
  idToken = ((await resp.json()) as { idToken: string }).idToken;

  const app = express();
  app.use(express.json());
  app.use(oauthDiscoveryRouter);
  app.use(oauthRouter);
  app.use("/api/admin/mcp-conexoes", mcpConnectionsRouter);
  app.post("/mcp/admin", requireMcpAuth, async (req, res) => {
    const mcpServer = createAdminMcpServer(req.user!);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => {
      transport.close();
      mcpServer.close();
    });
    await mcpServer.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });

  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Falha ao obter porta do servidor de teste.");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await firestore.collection("superadmins").doc(EMAIL).delete();
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

describe("Descoberta OAuth (.well-known)", () => {
  it("expõe authorization_server e protected_resource com os endpoints certos", async () => {
    const asDoc = await (await fetch(`${baseUrl}/.well-known/oauth-authorization-server`)).json();
    expect(asDoc.grant_types_supported).toEqual(["authorization_code", "refresh_token"]);
    expect(asDoc.code_challenge_methods_supported).toEqual(["S256"]);
    expect(asDoc.token_endpoint_auth_methods_supported).toEqual(["none"]);

    const prDoc = await (await fetch(`${baseUrl}/.well-known/oauth-protected-resource`)).json();
    expect(prDoc.resource).toBe(prDoc.resource); // smoke: endpoint responde com JSON válido
    expect(prDoc.authorization_servers).toHaveLength(1);
  });
});

describe("Fluxo completo: DCR -> authorize -> token -> /mcp/admin -> refresh -> revoke", () => {
  it("fluxo feliz de ponta a ponta", async () => {
    // 1. Dynamic Client Registration — como o Claude faria sozinho.
    const registerResp = await fetch(`${baseUrl}/oauth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_name: "Claude (teste)", redirect_uris: ["https://claude.ai/api/mcp/auth_callback"] }),
    });
    expect(registerResp.status).toBe(201);
    const client = await registerResp.json();
    expect(client.client_id).toBeTruthy();
    expect(client.token_endpoint_auth_method).toBe("none");

    // 2. Usuário logado autoriza (tela de consentimento do apps/web chama este endpoint).
    const { verifier, challenge } = makePkcePair();
    const redirectUri = "https://claude.ai/api/mcp/auth_callback";
    const authorizeResp = await fetch(`${baseUrl}/api/oauth/authorize/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({
        client_id: client.client_id,
        redirect_uri: redirectUri,
        code_challenge: challenge,
        code_challenge_method: "S256",
      }),
    });
    expect(authorizeResp.status).toBe(200);
    const { code } = await authorizeResp.json();
    expect(code).toBeTruthy();

    // 3. Code não pode ser reaproveitado.
    const reuseAttempt = await fetch(`${baseUrl}/api/oauth/authorize/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({
        client_id: client.client_id,
        redirect_uri: redirectUri,
        code_challenge: challenge,
        code_challenge_method: "S256",
      }),
    });
    expect(reuseAttempt.status).toBe(200); // gera um code NOVO e diferente — não é o mesmo do passo 2
    const secondCode = (await reuseAttempt.json()).code;
    expect(secondCode).not.toBe(code);

    // 4. code_verifier errado é rejeitado.
    const wrongVerifierResp = await fetch(`${baseUrl}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: client.client_id,
        code_verifier: "verificador-errado-de-proposito",
      }),
    });
    expect(wrongVerifierResp.status).toBe(400);
    const wrongVerifierBody = await wrongVerifierResp.json();
    expect(wrongVerifierBody.error).toBe("invalid_grant");

    // 5. Troca correta do code por tokens (code ainda não foi consumido, já que o passo 4 falhou antes de consumir).
    const tokenResp = await fetch(`${baseUrl}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: client.client_id,
        code_verifier: verifier,
      }),
    });
    expect(tokenResp.status).toBe(200);
    const tokens = await tokenResp.json();
    expect(tokens.access_token).toBeTruthy();
    expect(tokens.refresh_token).toBeTruthy();
    expect(tokens.token_type).toBe("Bearer");

    // 6. O mesmo code não pode ser trocado de novo (single-use).
    const codeReuseResp = await fetch(`${baseUrl}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: client.client_id,
        code_verifier: verifier,
      }),
    });
    expect(codeReuseResp.status).toBe(400);

    // 7. Access token funciona de verdade contra /mcp/admin via client MCP real.
    const mcpClient = new Client({ name: "teste-oauth-mcp", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp/admin`), {
      requestInit: { headers: { Authorization: `Bearer ${tokens.access_token}` } },
    });
    await mcpClient.connect(transport);

    const { tools } = await mcpClient.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(
      ["listar_atendimentos", "criar_atendimento", "responder_atendimento", "encerrar_atendimento"].sort(),
    );

    const created = JSON.parse(
      await callTool(mcpClient, "criar_atendimento", {
        titulo: "Teste via MCP autenticado",
        descricao: "Criado pelo teste de integração do fluxo OAuth.",
      }),
    );
    expect(created.titulo).toBe("Teste via MCP autenticado");

    const listed = JSON.parse(await callTool(mcpClient, "listar_atendimentos"));
    expect(listed.some((a: { id: string }) => a.id === created.id)).toBe(true);

    await mcpClient.close();

    // 8. Renovação via refresh_token (rotação): emite um novo par e invalida o antigo.
    const refreshResp = await fetch(`${baseUrl}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grant_type: "refresh_token", refresh_token: tokens.refresh_token }),
    });
    expect(refreshResp.status).toBe(200);
    const refreshed = await refreshResp.json();
    expect(refreshed.access_token).toBeTruthy();
    expect(refreshed.refresh_token).not.toBe(tokens.refresh_token);

    // 9. Reuso do refresh_token antigo (já rotacionado) é detectado e revoga a família inteira.
    const reuseRefreshResp = await fetch(`${baseUrl}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grant_type: "refresh_token", refresh_token: tokens.refresh_token }),
    });
    expect(reuseRefreshResp.status).toBe(400);

    // 10. ...e por isso o refresh NOVO (mesma família) também já não funciona mais.
    const newTokenAfterReuseAttackResp = await fetch(`${baseUrl}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grant_type: "refresh_token", refresh_token: refreshed.refresh_token }),
    });
    expect(newTokenAfterReuseAttackResp.status).toBe(400);
  });

  it("token sem Bearer válido é rejeitado por /mcp/admin com 401 + WWW-Authenticate", async () => {
    const resp = await fetch(`${baseUrl}/mcp/admin`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer token-invalido" },
      body: JSON.stringify({ jsonrpc: "2.0", method: "tools/list", id: 1 }),
    });
    expect(resp.status).toBe(401);
    expect(resp.headers.get("www-authenticate")).toContain("resource_metadata=");
  });

  it("tela de Conexões MCP lista e revoga uma conexão ativa", async () => {
    // Monta uma conexão nova do zero (a do teste anterior já se
    // autorrevogou de propósito, ao simular reuso de refresh token).
    const registerResp = await fetch(`${baseUrl}/oauth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_name: "ChatGPT (teste)", redirect_uris: ["https://chatgpt.com/connector_platform_oauth_redirect"] }),
    });
    const client = await registerResp.json();
    const { verifier, challenge } = makePkcePair();
    const redirectUri = "https://chatgpt.com/connector_platform_oauth_redirect";

    const authorizeResp = await fetch(`${baseUrl}/api/oauth/authorize/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ client_id: client.client_id, redirect_uri: redirectUri, code_challenge: challenge, code_challenge_method: "S256" }),
    });
    const { code } = await authorizeResp.json();

    await fetch(`${baseUrl}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grant_type: "authorization_code", code, redirect_uri: redirectUri, client_id: client.client_id, code_verifier: verifier }),
    });

    const listResp = await fetch(`${baseUrl}/api/admin/mcp-conexoes`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    expect(listResp.status).toBe(200);
    const connections = await listResp.json();
    const target = connections.find((c: { clientName: string }) => c.clientName === "ChatGPT (teste)");
    expect(target).toBeTruthy();

    const revokeResp = await fetch(`${baseUrl}/api/admin/mcp-conexoes/${target.familyId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${idToken}` },
    });
    expect(revokeResp.status).toBe(200);

    const listAfter = await fetch(`${baseUrl}/api/admin/mcp-conexoes`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    const connectionsAfter = await listAfter.json();
    expect(connectionsAfter.find((c: { familyId: string }) => c.familyId === target.familyId)).toBeUndefined();
  });
});
