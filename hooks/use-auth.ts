import * as Api from "@/lib/_core/api";
import * as Auth from "@/lib/_core/auth";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";

type UseAuthOptions = {
  autoFetch?: boolean;
};

const toAuthUser = (apiUser: Api.ApiUser): Auth.User => ({
  id: apiUser.id,
  openId: apiUser.openId,
  name: apiUser.name,
  email: apiUser.email,
  emailVerified: apiUser.emailVerified,
  loginMethod: apiUser.loginMethod,
  role: apiUser.role,
  lastSignedIn: new Date(apiUser.lastSignedIn),
});

export function useAuth(options?: UseAuthOptions) {
  const { autoFetch = true } = options ?? {};
  const [user, setUser] = useState<Auth.User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchUser = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Web platform: use cookie-based auth, fetch user from API
      if (Platform.OS === "web") {
        const apiUser = await Api.getMe();

        if (apiUser) {
          setUser(toAuthUser(apiUser));
          // Cache user info in localStorage for faster subsequent loads
          await Auth.setUserInfo(toAuthUser(apiUser));
        } else {
          setUser(null);
          await Auth.clearUserInfo();
        }
        return;
      }

      // Native platform: token-based auth, but the session must be validated
      // against the server (a cached user is NOT proof of a live session).
      const sessionToken = await Auth.getSessionToken();
      if (!sessionToken) {
        setUser(null);
        return;
      }

      const apiUser = await Api.getMe();
      if (apiUser) {
        setUser(toAuthUser(apiUser));
        await Auth.setUserInfo(toAuthUser(apiUser));
      } else {
        // Session expired or invalid: clear the local session.
        await Auth.removeSessionToken();
        await Auth.clearUserInfo();
        setUser(null);
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error("Failed to fetch user");
      console.error("[useAuth] fetchUser error:", error);
      setError(error);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<Auth.User> => {
      setLoading(true);
      setError(null);
      try {
        const authedUser = await Api.login(email, password);
        setUser(authedUser);
        return authedUser;
      } catch (err) {
        const error = err instanceof Error ? err : new Error("Login failed");
        console.error("[useAuth] login error:", error);
        setError(error);
        throw error;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const register = useCallback(
    async (name: string, email: string, password: string): Promise<Auth.User> => {
      setLoading(true);
      setError(null);
      try {
        const authedUser = await Api.register(name, email, password);
        setUser(authedUser);
        return authedUser;
      } catch (err) {
        const error = err instanceof Error ? err : new Error("Registration failed");
        console.error("[useAuth] register error:", error);
        setError(error);
        throw error;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await Api.logout();
    } catch (err) {
      console.error("[useAuth] Logout API call failed:", err);
      // Continue with logout even if API call fails
    } finally {
      await Auth.removeSessionToken();
      await Auth.clearUserInfo();
      setUser(null);
      setError(null);
    }
  }, []);

  const isAuthenticated = useMemo(() => Boolean(user), [user]);

  useEffect(() => {
    if (autoFetch) {
      if (Platform.OS === "web") {
        // Web: fetch user from API directly (user will login manually if needed)
        fetchUser();
      } else {
        // Native: check for cached user info first for faster initial load
        Auth.getUserInfo().then((cachedUser) => {
          if (cachedUser) {
            setUser(cachedUser);
            setLoading(false);
          } else {
            // No cached user, check session token
            fetchUser();
          }
        });
      }
    } else {
      setLoading(false);
    }
  }, [autoFetch, fetchUser]);

  return {
    user,
    loading,
    error,
    isAuthenticated,
    refresh: fetchUser,
    login,
    register,
    logout,
  };
}