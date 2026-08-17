import { createTRPCReact } from "@trpc/react-query";
import { httpBatchLink } from "@trpc/client";
import superjson from "superjson";
import type { AppRouter } from "../../../server/routers";

/**
 * tRPC React client for the ProfitNest backend.
 *
 * IMPORTANT (tRPC v11): the `transformer` must live inside `httpBatchLink`,
 * matching the server configuration.
 */
export const trpc = createTRPCReact<AppRouter>();

/**
 * API base URL. In production set VITE_ADMIN_API_URL at build time
 * (e.g. https://api.YOUR-DOMAIN.com). When unset the app talks same-origin
 * (the Vite dev server proxies /api to the backend).
 */
export function getApiBase(): string {
  const url = (import.meta.env.VITE_ADMIN_API_URL as string | undefined) ?? "";
  return url.replace(/\/$/, "");
}

const DEV_TOKEN_KEY = "pn_admin_token";

/** Optional Bearer token used for local development (see scripts/mint-token.mjs). */
export function getDevToken(): string | null {
  try {
    return localStorage.getItem(DEV_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setDevToken(token: string): void {
  try {
    localStorage.setItem(DEV_TOKEN_KEY, token);
  } catch {
    // ignore
  }
}

export function clearDevToken(): void {
  try {
    localStorage.removeItem(DEV_TOKEN_KEY);
  } catch {
    // ignore
  }
}

export function createTRPCClient() {
  return trpc.createClient({
    links: [
      httpBatchLink({
        url: `${getApiBase()}/api/trpc`,
        transformer: superjson,
        headers() {
          const token = getDevToken();
          return token ? { Authorization: `Bearer ${token}` } : {};
        },
        fetch(url, options) {
          return fetch(url, {
            ...options,
            credentials: "include",
          });
        },
      }),
    ],
  });
}