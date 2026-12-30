/**
 * Tools do servidor MCP ADMINISTRATIVO para a seção "Home" do site:
 * hero, banners legados e carrosséis de fotos. Espelha fielmente as
 * rotas REST em routes/admin.ts (/home-hero, /home-banners,
 * /home-carousels), reaproveitando as MESMAS funções de repositório
 * e as MESMAS regras de permissão (admin/superadmin), além de
 * gravar no mesmo log de auditoria.
 *
 * Em caso de permissão insuficiente, a tool retorna isError (não
 * lança) — assim o agente recebe uma mensagem clara em vez de um
 * erro de transporte.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  fallbackHomeHero,
  getHomeHero,
  setHomeHero,
  type HomeHero,
  type HomeHeroCta,
} from "../../data/siteConfig";
import { getHome } from "../../data/repository";
import {
  createHomeBanner,
  deleteHomeBanner,
  getHomeBanner,
  listAllHomeBanners,
  setHomeBanners,
  updateHomeBanner,
} from "../../data/bannersRepository";
import {
  createHomeCarousel,
  deleteHomeCarousel,
  deleteHomeCarouselImage,
  getHomeCarousel,
  listAllHomeCarousels,
  normalizeCarouselImages,
  setHomeCarousels,
  updateHomeCarousel,
  type HomeCarouselDoc,
} from "../../data/carouselsRepository";
import { logAdminAction } from "../../services/auditLog";
import { hasUpdateConflict } from "../../services/optimisticConcurrency";
import { toMediaUrl, toMediaUrls } from "../../utils/mediaUrl";
import type { AuthenticatedUser } from "../../middleware/auth";

function denied(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

const heroCtaSchema = z.object({
  label: z.string().min(1).describe("Texto do botão."),
  href: z.string().min(1).describe("Link de destino do botão."),
  order: z.number().describe("Ordem de exibição do botão."),
  hidden: z.boolean().describe("Se true, o botão fica oculto no site."),
});

const carouselImageSchema = z.union([
  z.string().min(1).describe("URL da foto."),
  z.object({
    url: z.string().min(1).describe("URL da foto."),
    hidden: z.boolean().optional().describe("Se true, a foto fica oculta no carrossel."),
  }),
]);

/** Uma instância por conexão, igual ao restante do servidor admin — recebe o usuário já autenticado. */
export function registerHomeTools(server: McpServer, user: AuthenticatedUser): void {
  server.registerTool(
    "ver_home_hero",
    {
      title: "Ver o hero da Home",
      description:
        "Lê o hero atualmente editado para a tela de admin: o documento salvo no Firestore, ou (se nunca foi " +
        "criado) o fallback derivado do conteúdo legado do site.",
      inputSchema: {},
    },
    async () => {
      const home = getHome();
      const saved = await getHomeHero();
      const hero = saved ? { ...saved, featured: saved.featured ?? true } : fallbackHomeHero(home.headings);
      return { content: [{ type: "text", text: JSON.stringify(hero, null, 2) }] };
    }
  );

  server.registerTool(
    "editar_home_hero",
    {
      title: "Editar o hero da Home",
      description:
        "Salva o hero da home inteiro: título, subtítulo, resumo e a lista de CTAs (cada uma com label, href, " +
        "order e hidden). A lista de CTAs é gerenciada como um todo (adicionar, remover, reordenar, " +
        "ocultar/mostrar) e persistida de uma vez só.",
      inputSchema: {
        title: z.string().describe("Título principal do hero."),
        subtitle: z.string().describe("Subtítulo do hero."),
        summary: z.string().describe("Resumo/texto de apoio do hero."),
        featured: z.boolean().describe("Se o hero deve ser exibido em destaque."),
        ctas: z.array(heroCtaSchema).describe("Lista completa de botões de chamada do hero."),
        expectedUpdatedAt: z
          .string()
          .optional()
          .describe("updatedAt esperado, para detectar conflito de edição concorrente."),
      },
    },
    async ({ title, subtitle, summary, featured, ctas, expectedUpdatedAt }) => {
      const normalized: HomeHero = {
        title,
        subtitle,
        summary,
        featured,
        ctas: ctas.map((cta: HomeHeroCta) => ({
          label: cta.label,
          href: cta.href,
          order: cta.order,
          hidden: cta.hidden,
        })),
      };

      const before = await getHomeHero();
      if (hasUpdateConflict(before?.updatedAt, expectedUpdatedAt)) {
        return denied("Conflito de edição: o hero foi alterado por outra pessoa desde a última leitura.");
      }
      await setHomeHero(normalized, user.email);
      await logAdminAction({
        actor: user.email,
        role: user.role,
        action: "update",
        entityType: "homeHero",
        entityId: "homeHero",
        before: before ?? null,
        after: normalized,
      });
      return { content: [{ type: "text", text: JSON.stringify(await getHomeHero(), null, 2) }] };
    }
  );

  server.registerTool(
    "listar_home_banners",
    {
      title: "Listar banners legados da Home",
      description:
        "Lista os banners legados que aparecem entre o hero novo e a galeria. Se nunca foram configurados, " +
        "inicializa a partir do conteúdo legado antes de retornar.",
      inputSchema: {},
    },
    async () => {
      let configured = await listAllHomeBanners();
      if (configured.length === 0) {
        await setHomeBanners(
          getHome().banners.map((banner) => ({
            id: banner.id,
            image: toMediaUrl(banner.localPath) ?? banner.localPath ?? banner.id,
            order: banner.order,
            hidden: false,
          }))
        );
        configured = await listAllHomeBanners();
      }
      return { content: [{ type: "text", text: JSON.stringify(configured, null, 2) }] };
    }
  );

  server.registerTool(
    "criar_home_banner",
    {
      title: "Criar banner da Home",
      description: "Cria um novo banner legado da home a partir de uma URL de imagem.",
      inputSchema: {
        image: z.string().min(1).describe("URL da imagem do banner."),
      },
    },
    async ({ image }) => {
      const trimmed = image.trim();
      if (!trimmed) return denied("image é obrigatório");
      const created = await createHomeBanner({ image: trimmed });
      await logAdminAction({
        actor: user.email,
        role: user.role,
        action: "create",
        entityType: "homeBanner",
        entityId: created.id,
        after: created,
      });
      return { content: [{ type: "text", text: JSON.stringify(created, null, 2) }] };
    }
  );

  server.registerTool(
    "editar_home_banner",
    {
      title: "Editar banner da Home",
      description: "Atualiza imagem, ordem e/ou visibilidade de um banner legado existente.",
      inputSchema: {
        id: z.string().describe("Id do banner."),
        image: z.string().min(1).optional().describe("Nova URL da imagem."),
        order: z.number().optional().describe("Nova ordem de exibição."),
        hidden: z.boolean().optional().describe("Se true, o banner fica oculto no site."),
        expectedUpdatedAt: z
          .string()
          .optional()
          .describe("updatedAt esperado, para detectar conflito de edição concorrente."),
      },
    },
    async ({ id, image, order, hidden, expectedUpdatedAt }) => {
      const before = await getHomeBanner(id);
      if (!before) return denied("Banner não encontrado.");
      if (hasUpdateConflict(before.updatedAt, expectedUpdatedAt)) {
        return denied("Conflito de edição: o banner foi alterado por outra pessoa desde a última leitura.");
      }
      const patch: Partial<Pick<import("../../data/bannersRepository").HomeBannerDoc, "image" | "order" | "hidden">> = {};
      if (image !== undefined) {
        if (!image.trim()) return denied("image deve ser uma string não vazia");
        patch.image = image.trim();
      }
      if (order !== undefined) patch.order = order;
      if (hidden !== undefined) patch.hidden = hidden;

      const updated = await updateHomeBanner(id, patch, user.email);
      await logAdminAction({
        actor: user.email,
        role: user.role,
        action: "update",
        entityType: "homeBanner",
        entityId: id,
        before,
        after: updated,
      });
      return { content: [{ type: "text", text: JSON.stringify(updated, null, 2) }] };
    }
  );

  server.registerTool(
    "remover_home_banner",
    {
      title: "Remover banner da Home (só superadmin)",
      description: "Exclui definitivamente um banner legado da home. Restrito a superadministradores.",
      inputSchema: {
        id: z.string().describe("Id do banner a remover."),
      },
    },
    async ({ id }) => {
      if (!user.isSuperAdmin) return denied("Só superadministradores podem remover banners da home.");
      const before = await getHomeBanner(id);
      if (!before) return denied("Banner não encontrado.");
      await deleteHomeBanner(id);
      await logAdminAction({
        actor: user.email,
        role: user.role,
        action: "delete",
        entityType: "homeBanner",
        entityId: id,
        before,
      });
      return { content: [{ type: "text", text: JSON.stringify({ ok: true }, null, 2) }] };
    }
  );

  server.registerTool(
    "listar_home_carousels",
    {
      title: "Listar carrosséis de fotos da Home",
      description:
        "Lista os carrosséis de fotos (galerias) que aparecem na home. Se nunca foram configurados, " +
        "inicializa a partir do conteúdo legado antes de retornar.",
      inputSchema: {},
    },
    async () => {
      let configured = await listAllHomeCarousels();
      if (configured.length === 0) {
        const home = getHome();
        await setHomeCarousels(
          home.carousels.map((c, index) => ({
            id: c.id,
            title: c.title ?? "",
            subtitle: c.subtitle ?? "",
            images: normalizeCarouselImages(toMediaUrls(c.localPaths ?? c.images ?? [])),
            order: index,
            hidden: false,
          }))
        );
        configured = await listAllHomeCarousels();
      }
      return { content: [{ type: "text", text: JSON.stringify(configured, null, 2) }] };
    }
  );

  server.registerTool(
    "criar_home_carousel",
    {
      title: "Criar carrossel de fotos da Home",
      description: "Cria um novo carrossel de fotos para a home. Exige pelo menos 3 fotos visíveis.",
      inputSchema: {
        title: z.string().optional().describe("Título do carrossel."),
        subtitle: z.string().optional().describe("Subtítulo do carrossel."),
        images: z
          .array(carouselImageSchema)
          .describe("Lista de fotos do carrossel (URLs, ou objetos {url, hidden})."),
      },
    },
    async ({ title, subtitle, images }) => {
      const normalizedImages = normalizeCarouselImages(images ?? []);
      if (normalizedImages.filter((image) => !image.hidden).length < 3) {
        return denied("Um carrossel deve ter pelo menos 3 imagens visíveis.");
      }
      const created = await createHomeCarousel({
        title: (title ?? "").trim(),
        subtitle: (subtitle ?? "").trim(),
        images: normalizedImages,
      });
      await logAdminAction({
        actor: user.email,
        role: user.role,
        action: "create",
        entityType: "homeCarousel",
        entityId: created.id,
        after: created,
      });
      return { content: [{ type: "text", text: JSON.stringify(created, null, 2) }] };
    }
  );

  server.registerTool(
    "editar_home_carousel",
    {
      title: "Editar carrossel de fotos da Home",
      description:
        "Atualiza título, subtítulo, ordem, visibilidade e/ou a lista de fotos de um carrossel existente. " +
        "Remover fotos por aqui não é permitido — use remover_imagem_home_carousel (restrito a " +
        "superadministradores).",
      inputSchema: {
        id: z.string().describe("Id do carrossel."),
        title: z.string().optional().describe("Novo título."),
        subtitle: z.string().optional().describe("Novo subtítulo."),
        images: z
          .array(carouselImageSchema)
          .optional()
          .describe("Lista completa de fotos (não pode remover fotos existentes; use a tool dedicada para isso)."),
        order: z.number().optional().describe("Nova ordem de exibição."),
        hidden: z.boolean().optional().describe("Se true, o carrossel fica oculto no site."),
        expectedUpdatedAt: z
          .string()
          .optional()
          .describe("updatedAt esperado, para detectar conflito de edição concorrente."),
      },
    },
    async ({ id, title, subtitle, images, order, hidden, expectedUpdatedAt }) => {
      const before = await getHomeCarousel(id);
      if (!before) return denied("Carrossel não encontrado.");
      if (hasUpdateConflict(before.updatedAt, expectedUpdatedAt)) {
        return denied("Conflito de edição: o carrossel foi alterado por outra pessoa desde a última leitura.");
      }
      const patch: Partial<Pick<HomeCarouselDoc, "title" | "subtitle" | "images" | "order" | "hidden">> = {};
      if (title !== undefined) patch.title = title.trim();
      if (subtitle !== undefined) patch.subtitle = subtitle.trim();
      if (images !== undefined) {
        const normalizedImages = normalizeCarouselImages(images);
        const beforeUrls = before.images.map((image) => image.url);
        const nextUrls = normalizedImages.map((image) => image.url);
        if (beforeUrls.some((url) => !nextUrls.includes(url))) {
          return denied("Remover fotos exige a tool remover_imagem_home_carousel (superadministrador).");
        }
        if (normalizedImages.filter((image) => !image.hidden).length < 3) {
          return denied("Um carrossel deve ter pelo menos 3 imagens visíveis.");
        }
        patch.images = normalizedImages;
      }
      if (order !== undefined) patch.order = order;
      if (hidden !== undefined) patch.hidden = hidden;

      const updated = await updateHomeCarousel(id, patch, user.email);
      await logAdminAction({
        actor: user.email,
        role: user.role,
        action: "update",
        entityType: "homeCarousel",
        entityId: id,
        before,
        after: updated,
      });
      return { content: [{ type: "text", text: JSON.stringify(updated, null, 2) }] };
    }
  );

  server.registerTool(
    "remover_imagem_home_carousel",
    {
      title: "Remover uma foto de um carrossel da Home (só superadmin)",
      description:
        "Remove uma foto específica (pelo índice) de um carrossel, mantendo pelo menos 3 fotos visíveis. " +
        "Restrito a superadministradores.",
      inputSchema: {
        id: z.string().describe("Id do carrossel."),
        imageIndex: z.number().int().min(0).describe("Índice (começando em 0) da foto a remover."),
      },
    },
    async ({ id, imageIndex }) => {
      if (!user.isSuperAdmin) return denied("Só superadministradores podem remover fotos de carrosséis.");
      const before = await getHomeCarousel(id);
      if (!before) return denied("Carrossel não encontrado.");
      if (before.images.filter((image) => !image.hidden).length <= 3 && !before.images[imageIndex]?.hidden) {
        return denied("Um carrossel deve manter pelo menos 3 imagens visíveis.");
      }
      const updated = await deleteHomeCarouselImage(id, imageIndex);
      if (!updated) return denied("Foto não encontrada.");
      await logAdminAction({
        actor: user.email,
        role: user.role,
        action: "delete",
        entityType: "homeCarouselImage",
        entityId: `${id}:${imageIndex}`,
        before,
        after: updated,
      });
      return { content: [{ type: "text", text: JSON.stringify(updated, null, 2) }] };
    }
  );

  server.registerTool(
    "remover_home_carousel",
    {
      title: "Remover carrossel de fotos da Home (só superadmin)",
      description: "Exclui definitivamente um carrossel de fotos da home. Restrito a superadministradores.",
      inputSchema: {
        id: z.string().describe("Id do carrossel a remover."),
      },
    },
    async ({ id }) => {
      if (!user.isSuperAdmin) return denied("Só superadministradores podem remover carrosséis da home.");
      const before = await getHomeCarousel(id);
      if (!before) return denied("Carrossel não encontrado.");
      await deleteHomeCarousel(id);
      await logAdminAction({
        actor: user.email,
        role: user.role,
        action: "delete",
        entityType: "homeCarousel",
        entityId: id,
        before,
      });
      return { content: [{ type: "text", text: JSON.stringify({ ok: true }, null, 2) }] };
    }
  );
}
