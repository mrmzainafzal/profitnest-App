import { clearDevToken, getApiBase, getDevToken, setDevToken } from "./trpc";

export type MeResponse = {
  id: number | null;
  openId: string | null;
  name: string | null;
  email: string | null;
  emailVerified: boolean;
  loginMethod: string | null;
  role: "user" | "admin";
  lastSignedIn: string | null;
};

function authHeaders(): Record<string, string> {
  const token = getDevToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Who is the session? Works with the session cookie and/or the dev token. */
export async function fetchMe(): Promise<MeResponse | null> {
  try {
    const res = await fetch(`${getApiBase()}/api/auth/me`, {
      headers: authHeaders(),
      credentials: "include",
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { user: MeResponse | null };
    return body.user;
  } catch {
    return null;
  }
}

export type LoginResult = {
  token: string;
  user: MeResponse;
};

/**
 * Sign in with email/password. The returned JWT is stored locally and sent
 * as a Bearer token; the server also sets the session cookie.
 */
export async function login(email: string, password: string): Promise<LoginResult> {
  const res = await fetch(`${getApiBase()}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
  });
  const body = (await res.json().catch(() => ({}))) as Partial<LoginResult> & { error?: string };
  if (!res.ok) {
    throw new Error(body.error || `Login failed (${res.status})`);
  }
  setDevToken(body.token ?? "");
  return body as LoginResult;
}

export async function logout(): Promise<void> {
  try {
    await fetch(`${getApiBase()}/api/auth/logout`, {
      method: "POST",
      headers: authHeaders(),
      credentials: "include",
    });
  } catch {
    // ignore network errors; local state is cleared regardless
  }
  clearDevToken();
}
