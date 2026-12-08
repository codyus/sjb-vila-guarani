"use client";

import { onAuthStateChanged, type User } from "firebase/auth";
import { createContext, useContext, useEffect, useState } from "react";
import { getFirebaseAuth } from "@/lib/firebaseClient";

interface AdminAuthState {
  user: User | null;
  loading: boolean;
  /** null enquanto não checamos ainda; depois, true/false definitivo. */
  isSuperAdmin: boolean | null;
}

const AdminAuthContext = createContext<AdminAuthState>({
  user: null,
  loading: true,
  isSuperAdmin: null,
});

/**
 * Observa o estado de login do Firebase Auth e confirma com o backend
 * (GET /api/admin/whoami) se o e-mail logado é superadmin — a
 * autorização real mora no backend (coleção `superadmins` no
 * Firestore), nunca só no cliente.
 */
export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSuperAdmin, setIsSuperAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(getFirebaseAuth(), async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsSuperAdmin(null);
        setLoading(false);
        return;
      }

      try {
        const token = await nextUser.getIdToken();
        const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "";
        const response = await fetch(`${apiUrl}/api/admin/whoami`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setIsSuperAdmin(response.ok);
      } catch {
        setIsSuperAdmin(false);
      } finally {
        setLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  return (
    <AdminAuthContext.Provider value={{ user, loading, isSuperAdmin }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  return useContext(AdminAuthContext);
}
