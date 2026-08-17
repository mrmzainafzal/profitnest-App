import { Platform } from "react-native";
import { getApiBaseUrl } from "@/constants/oauth";
import * as Auth from "./auth";

type ApiResponse<T> = {
  data?: T;
  error?: string;
};

export type ApiUser = {
  id: number;
  openId: string;
  name: string | null;
  email: string | null;
  emailVerified: boolean;
  loginMethod: string | null;
  role: "user" | "admin";
  lastSignedIn: string;
};

export async function apiCall<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {}),
  };

  // Native platforms carry the session token as a Bearer header; web uses the
  // session cookie set by the server (browser handles it automatically).
  if (Platform.OS !== "web") {
    const sessionToken = await Auth.getSessionToken();
    if (sessionToken) {
      headers["Authorization"] = `Bearer ${sessionToken}`;
    }
  }

  const baseUrl = getApiBaseUrl();
  // Ensure no double slashes between baseUrl and endpoint
  const cleanBaseUrl = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = baseUrl ? `${cleanBaseUrl}${cleanEndpoint}` : endpoint;

  try {
    const response = await fetch(url, {
      ...options,
      headers,
      credentials: "include",
    });

    console.log(`[API] ${options.method || "GET"} ${cleanEndpoint} -> ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error("[API] Error response:", errorText);
      let errorMessage = errorText;
      try {
        const errorJson = JSON.parse(errorText);
        errorMessage = errorJson.error || errorJson.message || errorText;
      } catch {
        // Not JSON, use text as is
      }
      throw new Error(errorMessage || `API call failed: ${response.statusText}`);
    }

    const contentType = response.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      const data = await response.json();
      return data as T;
    }

    const text = await response.text();
    return (text ? JSON.parse(text) : {}) as T;
  } catch (error) {
    console.error("[API] Request failed:", error);
    if (error instanceof Error) {
      throw error;
    }
    throw new Error("Unknown error occurred");
  }
}

function toAuthUser(apiUser: ApiUser): Auth.User {
  return {
    id: apiUser.id,
    openId: apiUser.openId,
    name: apiUser.name,
    email: apiUser.email,
    emailVerified: apiUser.emailVerified,
    loginMethod: apiUser.loginMethod,
    role: apiUser.role,
    lastSignedIn: new Date(apiUser.lastSignedIn),
  };
}

/**
 * Create an account and start a session.
 * Returns the stored user (token persisted on native platforms).
 */
export async function register(
  name: string,
  email: string,
  password: string,
): Promise<Auth.User> {
  const result = await apiCall<{ token: string; user: ApiUser }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password }),
  });
  return persistSession(result);
}

/**
 * Sign in with email/password and start a session.
 * Returns the stored user (token persisted on native platforms).
 */
export async function login(email: string, password: string): Promise<Auth.User> {
  const result = await apiCall<{ token: string; user: ApiUser }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  return persistSession(result);
}

/**
 * Store the session: token on native (web uses the Set-Cookie from the
 * login/register response) and the user profile on every platform.
 */
async function persistSession(result: { token: string; user: ApiUser }): Promise<Auth.User> {
  const user = toAuthUser(result.user);
  await Auth.setSessionToken(result.token);
  await Auth.setUserInfo(user);
  return user;
}

/** Update the account password (requires an active session). */
export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  await apiCall<void>("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

// Logout
export async function logout(): Promise<void> {
  await apiCall<void>("/api/auth/logout", {
    method: "POST",
  });
}

// Get current authenticated user (web uses cookie-based auth)
export async function getMe(): Promise<ApiUser | null> {
  try {
    const result = await apiCall<{ user: ApiUser | null }>("/api/auth/me");
    return result.user || null;
  } catch (error) {
    console.error("[API] getMe failed:", error);
    return null;
  }
}

export type { ApiResponse };
