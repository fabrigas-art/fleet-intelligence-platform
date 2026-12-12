import { useAuth, type User } from "../store/auth";

export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api";
type RefreshedSession = { user: User; accessToken: string };
let refreshInFlight: Promise<RefreshedSession | null> | null = null;

function refreshSession() {
  if (!refreshInFlight) {
    refreshInFlight = fetch(`${API_URL}/auth/refresh`, { method: "POST", credentials: "include" })
      .then(async (response) => response.ok ? response.json() as Promise<RefreshedSession> : null)
      .finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const send = (token: string | null) => fetch(`${API_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
  });
  const token = useAuth.getState().accessToken;
  let response = await send(token);
  if (response.status === 401 && token) {
    const session = await refreshSession();
    if (session) {
      useAuth.getState().setSession(session.user, session.accessToken);
      response = await send(session.accessToken);
    }
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({ message: "Request failed" })) as { message?: string; error?: { message?: string } };
    throw new Error(body.error?.message ?? body.message ?? "Request failed");
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
