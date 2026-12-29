import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, getToken, setLastEmail, setToken, setUnauthorizedHandler, type User } from "../lib/api";

interface Ctx {
  user: User | null; loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void; patchUser: (p: Partial<User>) => void;
}
const AuthCtx = createContext<Ctx>(null!);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!getToken());

  const logout = useCallback(() => { setToken(null); setUser(null); }, []);
  useEffect(() => { setUnauthorizedHandler(logout); }, [logout]);
  useEffect(() => {
    if (!getToken()) return;
    api<{ user: User }>("GET", "/auth/me").then((r) => setUser(r.user)).catch(() => setToken(null)).finally(() => setLoading(false));
  }, []);
  useEffect(() => { document.documentElement.classList.toggle("light", user?.theme === "light"); }, [user?.theme]);

  const finish = (r: { token: string; user: User }) => { setToken(r.token); setLastEmail(r.user.email); setUser(r.user); };
  const value: Ctx = {
    user, loading, logout,
    login: async (email, password) => finish(await api("POST", "/auth/login", { email, password })),
    register: async (name, email, password) => finish(await api("POST", "/auth/register", { name, email, password })),
    patchUser: (p) => setUser((u) => (u ? { ...u, ...p } : u)),
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
