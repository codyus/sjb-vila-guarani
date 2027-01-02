/**
 * Servidor Express do back-end da Paróquia São João Batista da Vila
 * Guarani. Expõe uma API REST (GET /api/home, /api/menu, /api/pastorais,
 * /api/missa-presencial) — nunca o front-end acessa o domínio antigo
 * (saojoaobatistavilaguarani.com.br), só este back-end. Mídia (fotos,
 * logos) é servida direto de um bucket público dedicado no GCS, não
 * passa por aqui (ver apps/api/src/utils/mediaUrl.ts).
 */
import cors from "cors";
import express from "express";
import { PORT, WEB_ORIGIN } from "./config";
import homeRouter from "./routes/home";
import menuRouter from "./routes/menu";
import missaPresencialRouter from "./routes/missaPresencial";
import pastoraisRouter from "./routes/pastorais";
import postsRouter from "./routes/posts";
import adminRouter from "./routes/admin";
import adminUploadRouter from "./routes/adminUpload";
import adminLogsRouter from "./routes/adminLogs";
import adminDashboardRouter from "./routes/adminDashboard";
import adminPastoraisRouter from "./routes/adminPastorais";
import adminMissaPresencialRouter from "./routes/adminMissaPresencial";
import sacramentosRouter from "./routes/sacramentos";
import adminSacramentosRouter from "./routes/adminSacramentos";
import adminEditingPresenceRouter from "./routes/adminEditingPresence";
import adminUsersRouter from "./routes/adminUsers";
import atendimentosRouter from "./routes/atendimentos";
import oauthDiscoveryRouter from "./routes/oauthDiscovery";
import oauthRouter from "./routes/oauth";
import mcpConnectionsRouter from "./routes/mcpConnections";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createParishMcpServer } from "./mcp/server";
import { createAdminMcpServer } from "./mcp/adminServer";
import { requireMcpAuth } from "./middleware/mcpAuth";
import { mcpAdminLimiter } from "./middleware/rateLimit";

const app = express();

app.set("trust proxy", true);

app.use(cors({ origin: WEB_ORIGIN }));
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Servidor MCP (Model Context Protocol) somente leitura, expondo o
// mesmo conteúdo público já servido pelas rotas /api/* abaixo (menu,
// missa presencial, notícias, pastorais, sacramentos) para agentes de
// IA. Transporte Streamable HTTP em modo stateless: cada requisição
// cria seu próprio McpServer/transport, sem sessão nem autenticação —
// não há nenhuma rota de escrita/admin exposta via MCP.
app.post("/mcp", async (req, res) => {
  const server = createParishMcpServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    transport.close();
    server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

app.get("/mcp", (_req, res) => {
  res.status(405).json({
    jsonrpc: "2.0",
    error: { code: -32000, message: "Method not allowed." },
    id: null,
  });
});

app.delete("/mcp", (_req, res) => {
  res.status(405).json({
    jsonrpc: "2.0",
    error: { code: -32000, message: "Method not allowed." },
    id: null,
  });
});

// Servidor MCP ADMINISTRATIVO — autenticado via OAuth 2.1 + PKCE próprio
// (ver routes/oauth.ts, routes/oauthDiscovery.ts e middleware/mcpAuth.ts).
// Pensado para conectar o Claude/ChatGPT ao admin com o usuário logado de
// verdade: as tools operam em nome desse usuário, com as mesmas regras
// de permissão (admin/superadmin) e o mesmo log de auditoria das rotas
// REST.
app.post("/mcp/admin", mcpAdminLimiter, requireMcpAuth, async (req, res) => {
  const server = createAdminMcpServer(req.user!);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    transport.close();
    server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

app.get("/mcp/admin", (_req, res) => {
  res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null });
});

app.delete("/mcp/admin", (_req, res) => {
  res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null });
});

// Metadados de descoberta OAuth (sem CORS restrito: são lidos por
// clientes MCP, não por browser) — precisam ficar em /.well-known/*.
// O router de oauth já aplica CORS restrito (WEB_ORIGIN) só na rota de
// consentimento (/api/oauth/authorize/complete); as demais (register,
// token, revoke) ficam abertas de propósito — são chamadas pelo
// próprio client MCP (Claude/ChatGPT), não pelo navegador do admin.
app.use(oauthDiscoveryRouter);
app.use(oauthRouter);

app.use("/api/home", homeRouter);
app.use("/api/menu", menuRouter);
app.use("/api/missa-presencial", missaPresencialRouter);
app.use("/api/pastorais", pastoraisRouter);
app.use("/api/sacramentos", sacramentosRouter);
app.use("/api/posts", postsRouter);
app.use("/api/admin", adminRouter);
app.use("/api/admin/upload", adminUploadRouter);
app.use("/api/admin/logs", adminLogsRouter);
app.use("/api/admin/dashboard-stats", adminDashboardRouter);
app.use("/api/admin/pastorais", adminPastoraisRouter);
app.use("/api/admin/missa-presencial", adminMissaPresencialRouter);
app.use("/api/admin/sacramentos", adminSacramentosRouter);
app.use("/api/admin/editing", adminEditingPresenceRouter);
app.use("/api/admin/users", adminUsersRouter);
app.use("/api/admin/atendimentos", atendimentosRouter);
app.use("/api/admin/mcp-conexoes", mcpConnectionsRouter);

app.use((_req, res) => {
  res.status(404).json({ error: "Rota não encontrada" });
});

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`[api] Paróquia São João Batista API rodando em http://localhost:${PORT}`);
});
