/**
 * Tools MCP administrativas para os Contatos do site — mesmo
 * repositório e mesmas regras de permissão (admin / superadmin) das
 * rotas REST equivalentes em routes/admin.ts (seção /contacts): GET e
 * PUT /contacts, POST /contacts/phones, PATCH
 * /contacts/phones/reorder e /contacts/phones/:index exigem apenas
 * requireAdmin; DELETE /contacts/phones/:index exige requireSuperAdmin.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  getContacts,
  setContacts,
  fallbackContacts,
  type SiteContacts,
  type ContactPhone,
} from "../../data/siteConfig";
import { logAdminAction } from "../../services/auditLog";
import { hasUpdateConflict } from "../../services/optimisticConcurrency";
import type { AuthenticatedUser } from "../../middleware/auth";

function denied(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

async function currentContacts(): Promise<SiteContacts> {
  return (await getContacts()) ?? fallbackContacts();
}

/** Registra as tools de Contatos no servidor MCP admin, reaproveitando as regras das rotas REST. */
export function registerContatosTools(server: McpServer, user: AuthenticatedUser): void {
  server.registerTool(
    "ver_contatos",
    {
      title: "Ver contatos do site",
      description:
        "Retorna os contatos atuais do site (telefones, whatsapp, facebook, instagram). Restrito a administradores.",
      inputSchema: {},
    },
    async () => {
      if (!user.isAdmin) return denied("Acesso restrito a administradores.");
      const contacts = await currentContacts();
      return { content: [{ type: "text", text: JSON.stringify(contacts, null, 2) }] };
    }
  );

  server.registerTool(
    "editar_contatos",
    {
      title: "Editar contatos do site",
      description:
        "Atualiza whatsapp, facebookUrl e instagramUrl dos contatos do site (telefones têm tools próprias). Restrito a administradores.",
      inputSchema: {
        whatsapp: z.string().describe("Número de WhatsApp exibido no site."),
        facebookUrl: z.string().describe("URL da página do Facebook."),
        instagramUrl: z.string().describe("URL do perfil do Instagram."),
        expectedUpdatedAt: z
          .string()
          .optional()
          .describe("updatedAt esperado, para evitar sobrescrever uma edição concorrente."),
      },
    },
    async ({ whatsapp, facebookUrl, instagramUrl, expectedUpdatedAt }) => {
      if (!user.isAdmin) return denied("Acesso restrito a administradores.");

      const before = await currentContacts();
      if (hasUpdateConflict(before.updatedAt, expectedUpdatedAt)) {
        return denied(
          `Conflito: os contatos foram alterados por outra pessoa depois que você carregou. Estado atual: ${JSON.stringify(
            before,
            null,
            2
          )}`
        );
      }

      const after: SiteContacts = {
        ...before,
        whatsapp: whatsapp.trim(),
        facebookUrl: facebookUrl.trim(),
        instagramUrl: instagramUrl.trim(),
      };
      await setContacts(after, user.email);
      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "update",
        entityType: "contacts",
        entityId: "contacts",
        before,
        after,
      });
      const result = await currentContacts();
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    }
  );

  server.registerTool(
    "adicionar_telefone_contato",
    {
      title: "Adicionar telefone de contato",
      description: "Adiciona um novo telefone à lista de contatos do site. Restrito a administradores.",
      inputSchema: {
        label: z.string().min(1).describe("Rótulo do telefone (ex: 'Secretaria')."),
        number: z.string().min(1).describe("Número do telefone."),
      },
    },
    async ({ label, number }) => {
      if (!user.isAdmin) return denied("Acesso restrito a administradores.");

      const before = await currentContacts();
      const created: ContactPhone = {
        label: label.trim(),
        number: number.trim(),
        order: before.phones.length,
        hidden: false,
      };
      if (!created.label || !created.number) {
        return denied("label e number não podem ficar vazios.");
      }
      const after = { ...before, phones: [...before.phones, created] };
      await setContacts(after);
      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "create",
        entityType: "contactPhone",
        entityId: String(created.order),
        before: null,
        after: created,
      });
      return { content: [{ type: "text", text: JSON.stringify(created, null, 2) }] };
    }
  );

  server.registerTool(
    "reordenar_telefones_contato",
    {
      title: "Reordenar telefones de contato",
      description:
        "Reordena a lista de telefones de contato a partir de uma permutação dos índices atuais. Restrito a administradores.",
      inputSchema: {
        orderedIndexes: z
          .array(z.number().int().nonnegative())
          .describe("Permutação dos índices atuais, na nova ordem desejada."),
      },
    },
    async ({ orderedIndexes }) => {
      if (!user.isAdmin) return denied("Acesso restrito a administradores.");

      const before = await currentContacts();
      const isValidPermutation =
        orderedIndexes.length === before.phones.length &&
        new Set(orderedIndexes).size === orderedIndexes.length &&
        orderedIndexes.every((index) => Number.isInteger(index) && index >= 0 && index < before.phones.length);
      if (!isValidPermutation) {
        return denied("orderedIndexes deve ser uma permutação dos índices atuais.");
      }

      const after = {
        ...before,
        phones: orderedIndexes.map((index, order) => ({ ...before.phones[index], order })),
      };
      await setContacts(after);
      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "reorder",
        entityType: "contactPhone",
        entityId: "contacts",
        before: before.phones,
        after: after.phones,
      });
      return { content: [{ type: "text", text: JSON.stringify(after.phones, null, 2) }] };
    }
  );

  server.registerTool(
    "editar_telefone_contato",
    {
      title: "Editar telefone de contato",
      description: "Edita um telefone de contato existente, identificado pelo índice. Restrito a administradores.",
      inputSchema: {
        index: z.number().int().nonnegative().describe("Índice do telefone na lista atual."),
        label: z.string().min(1).optional().describe("Novo rótulo do telefone."),
        number: z.string().min(1).optional().describe("Novo número do telefone."),
        hidden: z.boolean().optional().describe("Se o telefone deve ficar oculto."),
      },
    },
    async ({ index, label, number, hidden }) => {
      if (!user.isAdmin) return denied("Acesso restrito a administradores.");

      const before = await currentContacts();
      if (!Number.isInteger(index) || index < 0 || index >= before.phones.length) {
        return denied("Telefone não encontrado.");
      }
      const candidate: ContactPhone = {
        ...before.phones[index],
        ...(label !== undefined ? { label } : {}),
        ...(number !== undefined ? { number } : {}),
        ...(hidden !== undefined ? { hidden } : {}),
      };
      if (!candidate.label.trim() || !candidate.number.trim()) {
        return denied("Telefone inválido: label e number não podem ficar vazios.");
      }

      const phones = [...before.phones];
      phones[index] = {
        label: candidate.label.trim(),
        number: candidate.number.trim(),
        order: candidate.order,
        hidden: candidate.hidden,
      };
      const after = { ...before, phones };
      await setContacts(after);
      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: candidate.hidden !== before.phones[index].hidden ? "hide" : "update",
        entityType: "contactPhone",
        entityId: String(index),
        before: before.phones[index],
        after: phones[index],
      });
      return { content: [{ type: "text", text: JSON.stringify(phones[index], null, 2) }] };
    }
  );

  server.registerTool(
    "remover_telefone_contato",
    {
      title: "Remover telefone de contato (só superadmin)",
      description:
        "Remove um telefone de contato pelo índice. Restrito a superadministradores, igual à rota REST equivalente.",
      inputSchema: {
        index: z.number().int().nonnegative().describe("Índice do telefone na lista atual."),
      },
    },
    async ({ index }) => {
      if (!user.isSuperAdmin) return denied("Acesso restrito a superadministradores.");

      const before = await currentContacts();
      if (!Number.isInteger(index) || index < 0 || index >= before.phones.length) {
        return denied("Telefone não encontrado.");
      }
      const removed = before.phones[index];
      const after = {
        ...before,
        phones: before.phones
          .filter((_phone, phoneIndex) => phoneIndex !== index)
          .map((phone, order) => ({ ...phone, order })),
      };
      await setContacts(after);
      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "delete",
        entityType: "contactPhone",
        entityId: String(index),
        before: removed,
        after: null,
      });
      return { content: [{ type: "text", text: JSON.stringify({ ok: true }, null, 2) }] };
    }
  );
}
