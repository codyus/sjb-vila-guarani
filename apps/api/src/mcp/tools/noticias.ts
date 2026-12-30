/**
 * Tools MCP administrativas para notícias de "Acontece na Paróquia"
 * (posts). Espelha, 1:1, as rotas REST de apps/api/src/routes/admin.ts
 * (GET/POST/PATCH /posts, PATCH /posts/:id/trash, /restore, /content):
 * mesmas funções de repositório, mesmas validações e regras de
 * permissão (todas as rotas de /posts usam requireAdmin — nenhuma
 * exige superadmin), e mesmo log de auditoria (logAdminAction) com o
 * e-mail/role reais do usuário autenticado por trás do access token
 * MCP, não um client_id genérico.
 *
 * Em caso de corpo inválido ou conflito de concorrência, a tool
 * retorna isError (via denied()) em vez de lançar — assim o agente
 * recebe uma mensagem clara em vez de um erro de transporte, igual ao
 * padrão de mcp/adminServer.ts.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getBlogPosts } from "../../data/repository";
import { getAllPostMeta, setPostMeta } from "../../data/postMeta";
import { getAllPostContent, getPostContent, setPostContent } from "../../data/postContent";
import {
  changeCustomPostSlug,
  createCustomPost,
  ensurePreviewToken,
  listAllCustomPosts,
  updateCustomPost,
} from "../../data/customPosts";
import { plainTextToPostHtml, sanitizePostHtml } from "../../services/postHtml";
import { logAdminAction } from "../../services/auditLog";
import { hasUpdateConflict } from "../../services/optimisticConcurrency";
import { toMediaUrl, toMediaUrls, toMediaUrlFromSourceUrl } from "../../utils/mediaUrl";
import { formatLegacyDate } from "../../utils/dateFormat";
import type { AuthenticatedUser } from "../../middleware/auth";

function denied(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

/** Registra, no server MCP admin, as tools equivalentes às rotas de /posts (notícias). */
export function registerNoticiasTools(server: McpServer, user: AuthenticatedUser): void {
  server.registerTool(
    "listar_noticias",
    {
      title: "Listar notícias de Acontece na Paróquia",
      description:
        "Lista todas as notícias (posts legados do scraping + criados pelo admin), já mescladas e ordenadas por " +
        "data decrescente, com relatedIds, visibilidade (hidden), status da lixeira (deletedAtMs), resumo, " +
        "conteúdo HTML, status de publicação e link de prévia (quando aplicável).",
      inputSchema: {},
    },
    async () => {
      const legacyPosts = getBlogPosts();
      const customPosts = await listAllCustomPosts();
      const metaById = await getAllPostMeta();
      const contentById = await getAllPostContent();

      const legacyMapped = legacyPosts.map((p) => {
        const formattedDate = formatLegacyDate(p.dateText);
        return {
          id: p.id,
          slug: p.slug,
          title: p.title,
          dateText: formattedDate.dateText,
          dateISO: formattedDate.dateISO,
          dateSortKey: formattedDate.dateISO ? new Date(formattedDate.dateISO).getTime() : Number(p.id),
          image:
            toMediaUrl(p.featuredImage?.localPath) ??
            toMediaUrls(p.images.map((i) => i.localPath ?? "")).at(0) ??
            toMediaUrlFromSourceUrl(p.featuredImage?.url, "posts") ??
            toMediaUrlFromSourceUrl(p.images.at(0)?.url, "posts") ??
            null,
          relatedIds: metaById[p.id]?.relatedIds ?? [],
          hidden: metaById[p.id]?.hidden ?? false,
          deletedAtMs: metaById[p.id]?.deletedAtMs ?? null,
          subtitle: null,
          summary: metaById[p.id]?.summary ?? null,
          contentHtml: contentById[p.id]?.contentHtml ?? plainTextToPostHtml(p.contentText),
          metaUpdatedAt: metaById[p.id]?.updatedAt ?? null,
          contentUpdatedAt: contentById[p.id]?.updatedAt ?? null,
          published: true,
          previewToken: null,
        };
      });

      const customMapped = await Promise.all(
        customPosts.map(async (p) => {
          const parsedDate = new Date(p.dateISO);
          const dateSortKey = Number.isNaN(parsedDate.getTime()) ? p.createdAtMs : parsedDate.getTime();
          return {
            id: `custom-${p.id}`,
            slug: p.slug,
            title: p.title,
            dateText: p.dateText,
            dateISO: Number.isNaN(parsedDate.getTime()) ? null : parsedDate.toISOString(),
            dateSortKey,
            image: p.image ?? null,
            relatedIds: metaById[`custom-${p.id}`]?.relatedIds ?? [],
            hidden: metaById[`custom-${p.id}`]?.hidden ?? false,
            deletedAtMs: metaById[`custom-${p.id}`]?.deletedAtMs ?? null,
            subtitle: p.subtitle ?? null,
            summary: metaById[`custom-${p.id}`]?.summary ?? null,
            contentHtml: contentById[`custom-${p.id}`]?.contentHtml ?? "",
            metaUpdatedAt: metaById[`custom-${p.id}`]?.updatedAt ?? null,
            contentUpdatedAt: contentById[`custom-${p.id}`]?.updatedAt ?? null,
            published: p.published,
            previewToken: await ensurePreviewToken(p),
          };
        })
      );

      const merged = [...legacyMapped, ...customMapped].sort((a, b) => b.dateSortKey - a.dateSortKey);
      const result = merged.map(({ dateSortKey: _dateSortKey, ...rest }) => rest);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    }
  );

  server.registerTool(
    "criar_noticia",
    {
      title: "Criar uma notícia nova",
      description:
        "Cria uma notícia inteiramente nova (diferente dos posts legados, que vêm só-leitura do scraping). " +
        "A imagem de capa deve já ter sido enviada antes via upload e aqui recebe só a URL resultante. Começa " +
        "como rascunho (published:false) — o conteúdo é editado depois com editar_conteudo_noticia, e a " +
        "publicação com editar_noticia (published:true).",
      inputSchema: {
        title: z.string().min(1).describe("Título da notícia (obrigatório)."),
        image: z.string().optional().describe("URL da imagem de capa, já enviada via upload."),
        author: z.string().optional().describe("Nome do autor exibido na notícia."),
        subtitle: z.string().optional().describe("Subtítulo/linha de apoio exibida abaixo do título."),
      },
    },
    async ({ title, image, author, subtitle }) => {
      const trimmedTitle = title.trim();
      if (!trimmedTitle) return denied("title é obrigatório");
      const normalizedImage = image && image.trim() ? image.trim() : null;
      const normalizedAuthor = author && author.trim() ? author.trim() : undefined;
      const normalizedSubtitle = subtitle && subtitle.trim() ? subtitle.trim() : undefined;

      const created = await createCustomPost({
        title: trimmedTitle,
        image: normalizedImage,
        author: normalizedAuthor,
        subtitle: normalizedSubtitle,
      });
      const id = `custom-${created.id}`;

      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "create",
        entityType: "post",
        entityId: id,
        after: { title: created.title, slug: created.slug, image: created.image, subtitle: created.subtitle ?? null },
      });

      const result = {
        id,
        slug: created.slug,
        title: created.title,
        subtitle: created.subtitle ?? null,
        summary: null,
        dateText: created.dateText,
        dateISO: created.dateISO,
        image: created.image,
        relatedIds: [] as string[],
        hidden: false,
        contentHtml: "",
        published: created.published,
        previewToken: created.previewToken,
      };
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    }
  );

  server.registerTool(
    "editar_noticia",
    {
      title: "Editar metadados de uma notícia",
      description:
        "Salva metadados editáveis de uma notícia: notícias relacionadas, visibilidade, resumo, subtítulo, slug " +
        "e/ou status de publicação. subtitle, slug e published só podem ser alterados em notícias criadas pelo " +
        "admin (id começando com 'custom-') — posts legados do scraping não têm onde persistir esses campos. " +
        "Informe expectedUpdatedAt (valor de metaUpdatedAt já conhecido) para detectar edição concorrente.",
      inputSchema: {
        id: z.string().min(1).describe("Id da notícia (ex: 'custom-abc123' ou id numérico de post legado)."),
        relatedIds: z.array(z.string()).optional().describe("Lista de ids de notícias relacionadas."),
        hidden: z.boolean().optional().describe("Se true, oculta a notícia das listagens públicas."),
        summary: z.string().optional().describe("Resumo exibido nas listagens/cards."),
        subtitle: z.string().optional().describe("Subtítulo (só para notícias criadas pelo admin)."),
        slug: z.string().optional().describe("Novo slug (só para notícias criadas pelo admin)."),
        published: z.boolean().optional().describe("Status de publicação (só para notícias criadas pelo admin)."),
        expectedUpdatedAt: z
          .string()
          .optional()
          .describe("metaUpdatedAt já conhecido pelo chamador, para detectar conflito de edição concorrente."),
      },
    },
    async ({ id, relatedIds, hidden, summary, subtitle, slug, published, expectedUpdatedAt }) => {
      const metaPatch: { relatedIds?: string[]; hidden?: boolean; summary?: string } = {};

      if (relatedIds !== undefined) {
        metaPatch.relatedIds = relatedIds;
      }
      if (hidden !== undefined) {
        metaPatch.hidden = hidden;
      }
      if (summary !== undefined) {
        metaPatch.summary = summary.trim();
      }

      // Subtítulo, slug e status de publicação só existem no documento
      // customPosts (posts criados/migrados pelo admin) — posts legados do
      // scraping não têm onde persistir esses campos.
      if (subtitle !== undefined) {
        if (!id.startsWith("custom-")) {
          return denied("subtitle só pode ser editado em notícias criadas pelo admin");
        }
        await updateCustomPost(id.slice("custom-".length), { subtitle: subtitle.trim() });
      }

      let newSlug: string | undefined;
      if (slug !== undefined) {
        if (!slug.trim()) return denied("slug deve ser uma string não vazia");
        if (!id.startsWith("custom-")) {
          return denied("slug só pode ser editado em notícias criadas pelo admin");
        }
        const updated = await changeCustomPostSlug(id.slice("custom-".length), slug.trim());
        if (!updated) return denied("Notícia não encontrada");
        newSlug = updated.slug;
      }

      let newPublished: boolean | undefined;
      if (published !== undefined) {
        if (!id.startsWith("custom-")) {
          return denied("published só pode ser alterado em notícias criadas pelo admin");
        }
        await updateCustomPost(id.slice("custom-".length), { published });
        newPublished = published;
      }

      if (Object.keys(metaPatch).length === 0 && subtitle === undefined && newSlug === undefined && newPublished === undefined) {
        return denied("informe relatedIds, hidden, summary, subtitle, slug e/ou published");
      }

      const before = await getAllPostMeta().then((m) => m[id]);
      if (hasUpdateConflict(before?.updatedAt, expectedUpdatedAt)) {
        return denied(`Conflito de edição: esta notícia foi alterada por outra pessoa. Estado atual: ${JSON.stringify(before)}`);
      }
      if (Object.keys(metaPatch).length > 0) {
        await setPostMeta(id, metaPatch, user.email);
      }
      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: newPublished !== undefined ? (newPublished ? "publish" : "unpublish") : hidden !== undefined ? "hide" : "update",
        entityType: "post",
        entityId: id,
        before: before ?? null,
        after: {
          ...(before ?? {}),
          ...metaPatch,
          ...(subtitle !== undefined ? { subtitle } : {}),
          ...(newSlug !== undefined ? { slug: newSlug } : {}),
          ...(newPublished !== undefined ? { published: newPublished } : {}),
        },
      });
      const result = {
        ok: true,
        ...metaPatch,
        ...(subtitle !== undefined ? { subtitle } : {}),
        ...(newSlug !== undefined ? { slug: newSlug } : {}),
        ...(newPublished !== undefined ? { published: newPublished } : {}),
      };
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    }
  );

  server.registerTool(
    "mover_noticia_para_lixeira",
    {
      title: "Mover notícia para a lixeira",
      description:
        "Move uma notícia para a lixeira (soft-delete): continua existindo e fica oculta do público (igual a " +
        "hidden:true), marcada com deletedAtMs. Um job diário exclui definitivamente depois de 7 dias.",
      inputSchema: {
        id: z.string().min(1).describe("Id da notícia a mover para a lixeira."),
      },
    },
    async ({ id }) => {
      const before = await getAllPostMeta().then((m) => m[id]);
      const metaPatch = { hidden: true, deletedAtMs: Date.now() };
      await setPostMeta(id, metaPatch);
      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "delete",
        entityType: "post",
        entityId: id,
        before: before ?? null,
        after: { ...(before ?? {}), ...metaPatch },
      });
      const result = { ok: true, ...metaPatch };
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    }
  );

  server.registerTool(
    "restaurar_noticia",
    {
      title: "Restaurar notícia da lixeira",
      description:
        "Restaura uma notícia da lixeira: some de lá e volta a aparecer no site (hidden:false). Falha se a " +
        "notícia não estiver atualmente na lixeira.",
      inputSchema: {
        id: z.string().min(1).describe("Id da notícia a restaurar."),
      },
    },
    async ({ id }) => {
      const before = await getAllPostMeta().then((m) => m[id]);
      if (!before?.deletedAtMs) return denied("Este post não está na lixeira");
      const metaPatch = { hidden: false, deletedAtMs: null as number | null };
      await setPostMeta(id, metaPatch);
      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "update",
        entityType: "post",
        entityId: id,
        before,
        after: { ...before, ...metaPatch },
      });
      const result = { ok: true, ...metaPatch };
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    }
  );

  server.registerTool(
    "editar_conteudo_noticia",
    {
      title: "Editar o conteúdo (HTML) de uma notícia",
      description:
        "Salva o conteúdo HTML formatado de uma notícia, após sanitização no backend. Informe expectedUpdatedAt " +
        "(valor de contentUpdatedAt já conhecido) para detectar edição concorrente.",
      inputSchema: {
        id: z.string().min(1).describe("Id da notícia."),
        contentHtml: z.string().describe("Conteúdo HTML formatado da notícia."),
        expectedUpdatedAt: z
          .string()
          .optional()
          .describe("contentUpdatedAt já conhecido pelo chamador, para detectar conflito de edição concorrente."),
      },
    },
    async ({ id, contentHtml, expectedUpdatedAt }) => {
      const before = await getPostContent(id);
      if (hasUpdateConflict(before?.updatedAt, expectedUpdatedAt)) {
        return denied(`Conflito de edição: este conteúdo foi alterado por outra pessoa. Estado atual: ${JSON.stringify(before)}`);
      }
      const normalized = sanitizePostHtml(contentHtml);
      await setPostContent(id, { contentHtml: normalized }, user.email);
      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "update",
        entityType: "postContent",
        entityId: id,
        before: before ?? null,
        after: { contentHtml: normalized },
      });
      const result = await getPostContent(id);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    }
  );
}
