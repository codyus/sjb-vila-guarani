/**
 * Teste de integração do servidor MCP (Model Context Protocol) somente
 * leitura exposto em /mcp: sobe um app Express real (igual ao de
 * src/index.ts, montando a mesma rota /mcp), conecta um client MCP de
 * verdade via StreamableHTTPClientTransport, lista as tools e chama
 * cada uma, validando formato e conteúdo da resposta.
 *
 * Roda contra os emuladores do Firebase (ver package.json script
 * "test" -> firebase emulators:exec), então Firestore está vazio:
 * valida que cada tool ainda responde usando o fallback estático/
 * extraído, exatamente como as rotas REST públicas fazem.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createParishMcpServer } from "../src/mcp/server";

let server: Server;
let baseUrl: string;
let client: Client;

beforeAll(async () => {
  const app = express();
  app.use(express.json());

  app.post("/mcp", async (req, res) => {
    const mcpServer = createParishMcpServer();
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
  baseUrl = `http://127.0.0.1:${address.port}/mcp`;

  client = new Client({ name: "teste-integracao", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(baseUrl));
  await client.connect(transport);
});

afterAll(async () => {
  await client.close();
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

function firstText(result: Awaited<ReturnType<Client["callTool"]>>): string {
  const content = result.content as Array<{ type: string; text?: string }>;
  const textBlock = content.find((c) => c.type === "text");
  if (!textBlock?.text) throw new Error("Resposta da tool não contém bloco de texto.");
  return textBlock.text;
}

describe("Servidor MCP da Paróquia São João Batista (via Streamable HTTP)", () => {
  it("listTools retorna exatamente as 7 tools somente-leitura esperadas", async () => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name).sort();
    expect(names).toEqual(
      [
        "get_mass_schedule",
        "get_pastoral",
        "get_sacramento",
        "list_pastorais",
        "list_sacramentos",
        "navigate_site",
        "search_parish_news",
      ].sort()
    );
    // Nenhuma tool de escrita/admin deve ser exposta.
    for (const t of tools) {
      expect(t.name).not.toMatch(/admin|create|update|delete|seed|reorder/i);
    }
  });

  it("navigate_site retorna a estrutura de menu (logo, items, social)", async () => {
    const result = await client.callTool({ name: "navigate_site", arguments: {} });
    const menu = JSON.parse(firstText(result));
    expect(menu.logo).toEqual({ title: "Paróquia São João Batista", subtitle: "Vila Guarani" });
    expect(Array.isArray(menu.items)).toBe(true);
    expect(menu.items.length).toBeGreaterThan(0);
    expect(menu.items.map((i: { href: string }) => i.href)).toContain("/pastorais");
  });

  it("get_mass_schedule retorna os horários de missa presencial", async () => {
    const result = await client.callTool({ name: "get_mass_schedule", arguments: {} });
    const schedule = JSON.parse(firstText(result));
    expect(schedule).toHaveProperty("body");
    expect(Array.isArray(schedule.images)).toBe(true);
  });

  it("search_parish_news sem parâmetros retorna página paginada de notícias", async () => {
    const result = await client.callTool({ name: "search_parish_news", arguments: {} });
    const page = JSON.parse(firstText(result));
    expect(page).toHaveProperty("total");
    expect(page).toHaveProperty("offset", 0);
    expect(page).toHaveProperty("limit", 10);
    expect(Array.isArray(page.posts)).toBe(true);
  });

  it("search_parish_news com limit aplica paginação", async () => {
    const result = await client.callTool({ name: "search_parish_news", arguments: { limit: 2 } });
    const page = JSON.parse(firstText(result));
    expect(page.limit).toBe(2);
    expect(page.posts.length).toBeLessThanOrEqual(2);
  });

  it("list_pastorais lista pastorais com fallback para dados extraídos", async () => {
    const result = await client.callTool({ name: "list_pastorais", arguments: {} });
    const pastorais = JSON.parse(firstText(result));
    expect(Array.isArray(pastorais)).toBe(true);
    expect(pastorais.length).toBeGreaterThan(0);
    expect(pastorais[0]).toHaveProperty("id");
    expect(pastorais[0]).toHaveProperty("title");
  });

  it("get_pastoral retorna detalhe de uma pastoral existente", async () => {
    const list = await client.callTool({ name: "list_pastorais", arguments: {} });
    const pastorais = JSON.parse(firstText(list)) as Array<{ id: string }>;
    const id = pastorais[0].id;

    const result = await client.callTool({ name: "get_pastoral", arguments: { id } });
    const pastoral = JSON.parse(firstText(result));
    expect(pastoral.id).toBe(id);
    expect(pastoral).toHaveProperty("title");
  });

  it("get_pastoral com id inexistente retorna isError", async () => {
    const result = await client.callTool({ name: "get_pastoral", arguments: { id: "id-que-nao-existe-123" } });
    expect(result.isError).toBe(true);
  });

  it("list_sacramentos lista os sacramentos com fallback estático", async () => {
    const result = await client.callTool({ name: "list_sacramentos", arguments: {} });
    const sacramentos = JSON.parse(firstText(result)) as Array<{ id: string; nome: string }>;
    expect(Array.isArray(sacramentos)).toBe(true);
    expect(sacramentos.map((s) => s.id)).toContain("batismo");
  });

  it("get_sacramento retorna detalhe de um sacramento (fallback estático)", async () => {
    const result = await client.callTool({ name: "get_sacramento", arguments: { id: "batismo" } });
    const sacramento = JSON.parse(firstText(result));
    expect(sacramento.id).toBe("batismo");
    expect(sacramento.nome).toBe("Batismo");
    expect(Array.isArray(sacramento.requisitos)).toBe(true);
  });

  it("get_sacramento com id inexistente retorna isError", async () => {
    const result = await client.callTool({ name: "get_sacramento", arguments: { id: "nao-existe" } });
    expect(result.isError).toBe(true);
  });
});
