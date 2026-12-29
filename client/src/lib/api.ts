const KEY = "pennywise_token"; // only the JWT lives in the browser; all financial data lives in the database
const EMAIL_KEY = "pennywise_last_email";
export const DATA_CHANGED_EVENT = "pennywise:data-changed";
export const DATA_CHANGED_STORAGE_KEY = "pennywise_data_changed";
export const getToken = () => localStorage.getItem(KEY);
export const setToken = (t: string | null) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY));
export const getLastEmail = () => localStorage.getItem(EMAIL_KEY) ?? "";
export const setLastEmail = (email: string) => localStorage.setItem(EMAIL_KEY, email);

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}
let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void): void => { onUnauthorized = fn; };

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch("/api" + path, {
      method,
      headers: { "Content-Type": "application/json", ...(getToken() && { Authorization: `Bearer ${getToken()}` }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check that the backend is running.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("/auth/login")) onUnauthorized();
    throw new ApiError(data.error ?? "Something went wrong.", res.status);
  }
  const resource = path.split("?")[0];
  if (method !== "GET" && /^\/(transactions|demo-data|dashboard|analytics|budgets|goals|recurring|calendar|reports|categories)(\/|$)/.test(resource)) {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
      localStorage.setItem(DATA_CHANGED_STORAGE_KEY, `${Date.now()}-${Math.random()}`);
    }
  }
  return data as T;
}

export interface User { id: string; name: string; email: string; currency: string; theme: "dark" | "light" }
export interface Category { id: string; name: string; type: "INCOME" | "EXPENSE"; color: string }
export interface Tx {
  id: string; type: "INCOME" | "EXPENSE"; amount: number; description: string; date: string;
  paymentMethod: string; category: { id: string; name: string; color: string };
}
export const PAYMENT_METHODS = ["Cash", "UPI", "Credit Card", "Debit Card", "Net Banking", "Wallet", "Other"];
