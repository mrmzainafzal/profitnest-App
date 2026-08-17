import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { fetchMe, logout } from "../lib/api";
import { clearDevToken } from "../lib/trpc";
import { LoginPage } from "../pages/Login";

type AuthStatus =
  | { state: "loading" }
  | { state: "anonymous" }
  | { state: "denied"; name: string | null }
  | { state: "authed"; name: string | null };

export function AuthGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>({ state: "loading" });
  const [checkedAt, setCheckedAt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const me = await fetchMe();
      if (cancelled) return;
      if (!me?.openId) {
        setStatus({ state: "anonymous" });
      } else if (me.id == null || me.role !== "admin") {
        // id is null for cron/system sessions, and only admins may use this
        // console — the backend enforces the same check.
        setStatus({ state: "denied", name: me.name });
      } else {
        setStatus({ state: "authed", name: me.name });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [checkedAt]);

  const signOut = async () => {
    await logout();
    setStatus({ state: "anonymous" });
  };

  if (status.state === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="flex items-center gap-3 text-slate-500">
          <svg className="h-6 w-6 animate-spin" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
            />
          </svg>
          Checking session…
        </div>
      </div>
    );
  }

  if (status.state === "anonymous") {
    return <LoginPage onSignedIn={() => setCheckedAt(Date.now())} />;
  }

  if (status.state === "denied") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
        <div className="w-full max-w-md rounded-xl bg-white p-8 text-center shadow">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
            <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728L5.636 5.636m12.728 12.728L5.636 5.636"
              />
            </svg>
          </div>
          <h1 className="text-lg font-semibold">Access denied</h1>
          <p className="mt-2 text-sm text-slate-600">
            This dashboard is restricted to administrators. The signed-in account
            {status.name ? ` (${status.name})` : ""} does not have the admin role.
          </p>
          <button
            className="mt-6 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
            onClick={signOut}
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  return children;
}