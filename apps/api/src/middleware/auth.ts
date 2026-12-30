import type { NextFunction, Request, Response } from "express";
import { adminAuth, firestore } from "../firebaseAdmin";

export type AdminRole = "admin" | "superadmin";

export interface AuthenticatedUser {
  uid: string;
  email: string;
  /** undefined quando o e-mail não está na coleção `superadmins`. */
  role?: AdminRole;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  /** IP do cliente (via X-Forwarded-For, com "trust proxy" habilitado no Express). Usado nos logs de auditoria. */
  ip: string;
}

declare module "express-serve-static-core" {
  interface Request {
    user?: AuthenticatedUser;
  }
}

/**
 * IP real do cliente. Com `app.set("trust proxy", true)` no Express,
 * `req.ip` já resolve o primeiro IP de `X-Forwarded-For` (o mais à
 * esquerda, mais próximo do cliente, conforme o Cloud Run/Load
 * Balancer do Google anexam); caímos pro IP da conexão TCP como
 * último recurso (ex: ambiente local sem proxy).
 */
export function getClientIp(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? "unknown";
}

/**
 * Verifica o ID token do Firebase Auth enviado em
 * `Authorization: Bearer *** e checa se o e-mail do usuário está
 * na coleção `superadmins` do Firestore. Cada documento tem um campo
 * `role: 'admin' | 'superadmin'`; documentos antigos (criados antes
 * desse campo existir) são tratados como 'superadmin' para manter
 * compatibilidade com quem já tinha acesso.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Token de autenticação ausente" });
    return;
  }

  const idToken = header.slice("Bearer ".length);

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = decoded.email;
    if (!email) {
      res.status(403).json({ error: "Conta sem e-mail associado" });
      return;
    }

    const adminDoc = await firestore.collection("superadmins").doc(email).get();
    const role: AdminRole | undefined = adminDoc.exists
      ? ((adminDoc.data()?.role as AdminRole | undefined) ?? "superadmin")
      : undefined;

    req.user = {
      uid: decoded.uid,
      email,
      role,
      isSuperAdmin: role === "superadmin",
      isAdmin: role === "admin" || role === "superadmin",
      ip: getClientIp(req),
    };
    next();
  } catch (error) {
    console.error("Falha ao verificar token de autenticação:", error);
    res.status(401).json({ error: "Token inválido ou expirado" });
  }
}

/** Usar depois de requireAuth: exige papel admin OU superadmin. */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user?.isAdmin) {
    res.status(403).json({ error: "Acesso restrito a administradores" });
    return;
  }
  next();
}

/** Usar depois de requireAuth: exige papel superadmin (ex: exclusões). */
export function requireSuperAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user?.isSuperAdmin) {
    res.status(403).json({ error: "Acesso restrito a superadministradores" });
    return;
  }
  next();
}
