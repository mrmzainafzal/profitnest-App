import * as ReactNative from "react-native";

const env = {
  // EXPO_PUBLIC_API_URL is the production API base URL.
  // EXPO_PUBLIC_API_BASE_URL is kept as a backwards-compatible fallback.
  apiBaseUrl:
    process.env.EXPO_PUBLIC_API_URL ??
    process.env.EXPO_PUBLIC_API_BASE_URL ??
    "",
};

export const API_BASE_URL = env.apiBaseUrl;

/**
 * Get the API base URL.
 * Priority:
 *  1. EXPO_PUBLIC_API_URL (production, e.g. https://api.YOUR-DOMAIN.com)
 *  2. EXPO_PUBLIC_API_BASE_URL (legacy fallback)
 *  3. Web dev: derive from current hostname (Metro 8081 -> API 3000)
 *  4. Empty string (relative URL) - local development fallback
 */
export function getApiBaseUrl(): string {
  // If API_BASE_URL is set, use it
  if (API_BASE_URL) {
    return API_BASE_URL.replace(/\/$/, "");
  }

  // On web, derive from current hostname by replacing port 8081 with 3000
  if (ReactNative.Platform.OS === "web" && typeof window !== "undefined" && window.location) {
    const { protocol, hostname } = window.location;
    // Pattern: 8081-sandboxid.region.domain -> 3000-sandboxid.region.domain
    const apiHostname = hostname.replace(/^8081-/, "3000-");
    if (apiHostname !== hostname) {
      return `${protocol}//${apiHostname}`;
    }
  }

  // Fallback to empty (will use relative URL)
  return "";
}

export const SESSION_TOKEN_KEY = "app_session_token";
export const USER_INFO_KEY = "profitnest-user-info";
