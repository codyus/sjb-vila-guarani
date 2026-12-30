/**
 * Tools MCP para gestão de usuários administrativos (coleção
 * `superadmins`). Espelha TODAS as rotas de routes/adminUsers.ts —
 * que no REST exige requireSuperAdmin em TODO o router (router.use),
 * então aqui TODAS as tools abaixo checam user.isSuperAdmin antes de
 * qualquer coisa, igual o REST faz.
 */
import * as nodeCrypto from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  countSuperAdmins,
  createAdminUser,
  deleteAdminUser,
  getAdminUser,
  listAdminUsers,
  updateAdminUserRole,
  type AdminRole,
} from "../../data/adminUsersRepository";
import { adminAuth } from "../../firebaseAdmin";
import { logAdminAction } from "../../services/auditLog";
import { sendFirebasePasswordResetEmail } from "../../services/firebaseAuthEmail";
import type { AuthenticatedUser } from "../../middleware/auth";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidRole(value: unknown): value is AdminRole {
  return value === "admin" || value === "superadmin";
}

function randomInitialPassword(): string {
  return nodeCrypto.randomBytes(24).toString("base64url");
}

function denied(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

const DENIED_MESSAGE = "Só superadministradores podem gerenciar usuários administrativos.";

export function registerUsuariosTools(server: McpServer, user: AuthenticatedUser): void {
  server.registerTool(
    "listar_usuarios_admin",
    {
      title: "Listar usuários administrativos (só superadmin)",
      description: "Lista todos os usuários com acesso administrativo (admin/superadmin) cadastrados. Restrito a superadministradores.",
      inputSchema: {},
    },
    async () => {
      if (!user.isSuperAdmin) return denied(DENIED_MESSAGE);
      const users = await listAdminUsers();
      return { content: [{ type: "text", text: JSON.stringify(users, null, 2) }] };
    }
  );

  server.registerTool(
    "conceder_acesso_admin",
    {
      title: "Conceder acesso administrativo a um e-mail (só superadmin)",
      description:
        "Concede acesso administrativo (role 'admin' ou 'superadmin') a um e-mail. Não cria conta no Firebase Auth — " +
        "a pessoa precisa já ter (ou criar depois) uma conta com esse e-mail para conseguir logar. Restrito a superadministradores.",
      inputSchema: {
        email: z.string().email().describe("E-mail da pessoa."),
        role: z.enum(["admin", "superadmin"]).describe("Papel a conceder."),
      },
    },
    async ({ email: rawEmail, role }) => {
      if (!user.isSuperAdmin) return denied(DENIED_MESSAGE);
      const email = rawEmail.trim().toLowerCase();
      if (!EMAIL_RE.test(email)) return denied("E-mail inválido.");
      if (!isValidRole(role)) return denied("role deve ser 'admin' ou 'superadmin'.");

      const existing = await getAdminUser(email);
      if (existing) return denied("Este e-mail já tem acesso administrativo.");

      const created = await createAdminUser({ email, role, createdBy: user.email });

      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "create",
        entityType: "adminUser",
        entityId: email,
        after: { email, role },
      });

      return { content: [{ type: "text", text: JSON.stringify(created, null, 2) }] };
    }
  );

  server.registerTool(
    "editar_papel_usuario_admin",
    {
      title: "Alterar o papel (admin/superadmin) de um usuário administrativo (só superadmin)",
      description:
        "Altera o papel de um usuário administrativo já existente. Bloqueia a operação se o alvo for o único " +
        "superadmin restante e a troca o rebaixaria para admin comum (evita lockout). Restrito a superadministradores.",
      inputSchema: {
        email: z.string().email().describe("E-mail do usuário administrativo a alterar."),
        role: z.enum(["admin", "superadmin"]).describe("Novo papel."),
      },
    },
    async ({ email: rawEmail, role }) => {
      if (!user.isSuperAdmin) return denied(DENIED_MESSAGE);
      const email = rawEmail.trim().toLowerCase();
      if (!isValidRole(role)) return denied("role deve ser 'admin' ou 'superadmin'.");

      const before = await getAdminUser(email);
      if (!before) return denied("Usuário administrativo não encontrado.");

      if (before.role === "superadmin" && role !== "superadmin") {
        const superAdminCount = await countSuperAdmins();
        if (superAdminCount <= 1) return denied("Não é possível remover o único superadministrador restante.");
      }

      const updated = await updateAdminUserRole(email, role, user.email);

      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "update",
        entityType: "adminUser",
        entityId: email,
        before: { email: before.email, role: before.role },
        after: { email, role },
      });

      return { content: [{ type: "text", text: JSON.stringify(updated, null, 2) }] };
    }
  );

  server.registerTool(
    "revogar_acesso_admin",
    {
      title: "Revogar acesso administrativo de um e-mail (só superadmin)",
      description:
        "Revoga o acesso administrativo (remove o documento de superadmins). A conta do Firebase Auth em si não é " +
        "tocada. Bloqueia se o alvo for o único superadmin restante. Restrito a superadministradores.",
      inputSchema: {
        email: z.string().email().describe("E-mail do usuário administrativo a revogar."),
      },
    },
    async ({ email: rawEmail }) => {
      if (!user.isSuperAdmin) return denied(DENIED_MESSAGE);
      const email = rawEmail.trim().toLowerCase();

      const before = await getAdminUser(email);
      if (!before) return denied("Usuário administrativo não encontrado.");

      if (before.role === "superadmin") {
        const superAdminCount = await countSuperAdmins();
        if (superAdminCount <= 1) return denied("Não é possível remover o único superadministrador restante.");
      }

      await deleteAdminUser(email);

      await logAdminAction({
        actor: user.email,
        role: user.role,
        ip: user.ip,
        action: "delete",
        entityType: "adminUser",
        entityId: email,
        before: { email: before.email, role: before.role },
        after: null,
      });

      return { content: [{ type: "text", text: JSON.stringify({ ok: true }, null, 2) }] };
    }
  );

  server.registerTool(
    "criar_usuarios_admin_em_lote",
    {
      title: "Criar várias contas administrativas de uma vez (só superadmin)",
      description:
        "Cria até 25 contas administrativas de uma vez: cria a conta no Firebase Auth (se ainda não existir), " +
        "concede o papel, e dispara e-mail de 'defina sua senha'. Restrito a superadministradores.",
      inputSchema: {
        role: z.enum(["admin", "superadmin"]).describe("Papel a conceder a todos os e-mails da lista."),
        users: z
          .array(z.object({ email: z.string().email(), name: z.string().optional() }))
          .min(1)
          .max(25)
          .describe("Lista de até 25 pessoas (email obrigatório, name opcional)."),
      },
    },
    async ({ role, users }) => {
      if (!user.isSuperAdmin) return denied(DENIED_MESSAGE);
      if (!isValidRole(role)) return denied("role deve ser 'admin' ou 'superadmin'.");

      const results: Array<{
        email: string;
        status: "created" | "granted_existing_account" | "already_exists" | "error";
        message?: string;
      }> = [];

      for (const raw of users) {
        const email = raw.email.trim().toLowerCase();
        const name = raw.name?.trim() || undefined;

        if (!EMAIL_RE.test(email)) {
          results.push({ email: email || "(vazio)", status: "error", message: "e-mail inválido" });
          continue;
        }

        const existingRole = await getAdminUser(email);
        if (existingRole) {
          results.push({ email, status: "already_exists", message: "já tem acesso administrativo" });
          continue;
        }

        let status: "created" | "granted_existing_account";
        try {
          await adminAuth.createUser({ email, password: randomInitialPassword(), displayName: name, emailVerified: false });
          status = "created";
        } catch (err) {
          const code = (err as { code?: string }).code;
          if (code === "auth/email-already-exists") {
            status = "granted_existing_account";
          } else {
            results.push({ email, status: "error", message: `Falha ao criar conta: ${(err as Error).message}` });
            continue;
          }
        }

        await createAdminUser({ email, role, createdBy: user.email });

        await logAdminAction({
          actor: user.email,
          role: user.role,
          ip: user.ip,
          action: "create",
          entityType: "adminUser",
          entityId: email,
          after: { email, role, name: name ?? null, status },
        });

        if (status === "created") {
          try {
            await sendFirebasePasswordResetEmail(email);
          } catch (err) {
            results.push({
              email,
              status: "created",
              message: `Conta criada, mas o e-mail de definição de senha falhou: ${(err as Error).message}`,
            });
            continue;
          }
        }

        results.push({ email, status });
      }

      return { content: [{ type: "text", text: JSON.stringify({ results }, null, 2) }] };
    }
  );
}
