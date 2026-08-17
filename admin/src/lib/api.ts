import { clearDevToken, getApiBase, getDevToken } from "./trpc";

export type MeResponse = {
  id: number | null;
  openId: string | null;
  name: string | null;
  email: string | null;
  loginMethod: string | null;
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