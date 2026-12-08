import type { NextFunction, Request, Response } from "express";
import { adminAuth, firestore } from "../firebaseAdmin";

export interface AuthenticatedUser {
  uid: string;
  email: string;
  isSuperAdmin: boolean;
}

declare module "express-serve-static-core" {
  interface Request {
    user?: AuthenticatedUser;
  }
}

/**
 * Verifica o ID token do Firebase Auth enviado em
 * `Authorization: Bearer <token>` e checa se o e-mail do usuário está
 * na coleção `superadmins` do Firestore. Por ora só existe o papel
 * "superadmin" (acesso irrestrito); outros papéis podem ser
 * adicionados depois sem mudar o contrato desta função.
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

    const superAdminDoc = await firestore.collection("superadmins").doc(email).get();

    req.user = {
      uid: decoded.uid,
      email,
      isSuperAdmin: superAdminDoc.exists,
    };
    next();
  } catch (error) {
    console.error("Falha ao verificar token de autenticação:", error);
    res.status(401).json({ error: "Token inválido ou expirado" });
  }
}

/** Usar depois de requireAuth: exige que o usuário seja superadmin. */
export function requireSuperAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user?.isSuperAdmin) {
    res.status(403).json({ error: "Acesso restrito a superadministradores" });
    return;
  }
  next();
}
