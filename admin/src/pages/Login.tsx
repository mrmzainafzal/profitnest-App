import { KeyRound, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../components/ui";
import { clearDevToken, getApiBase, getDevToken, setDevToken } from "../lib/trpc";

const APP_ID = (import.meta.env.VITE_ADMIN_APP_ID as string | undefined) ?? "";
const PORTAL_URL = (import.meta.env.VITE_ADMIN_OAUTH_PORTAL_URL as string | undefined) ?? "";

export function LoginPage({ onSignedIn }: { onSignedIn: () => void }) {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasLocalToken = !!getDevToken();

  const oauthUrl = useMemo(() => {
    if (!PORTAL_URL || !APP_ID) return null;
    const redirectUri = `${getApiBase()}/api/oauth/callback?redirect=${encodeURIComponent(
      window.location.origin,
    )}`;
    const url = new URL(`${PORTAL_URL}/app-auth`);
    url.searchParams.set("appId", APP_ID);
    url.searchParams.set("redirectUri", redirectUri);
    url.searchParams.set("state", btoa(redirectUri));
    url.searchParams.set("type", "signIn");
    return url.toString();
  }, []);

  const useToken = () => {
    const value = token.trim();
    if (!value) {
      setError("Paste a session token first.");
      return;
    }
    setDevToken(value);
    setBusy(true);
    setError(null);
    onSignedIn();
  };

  const clearToken = () => {
    clearDevToken();
    setToken("");
    onSignedIn();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500 text-white">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">ProfitNest Admin</h1>
            <p className="text-sm text-slate-400">Operations console</p>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-2xl">
          {oauthUrl ? (
            <a href={oauthUrl} className="block">
              <Button className="w-full justify-center" type="button">
                Sign in with OAuth
              </Button>
            </a>
          ) : (
            <div className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
              OAuth is not configured. Set <code>VITE_ADMIN_OAUTH_PORTAL_URL</code> and{" "}
              <code>VITE_ADMIN_APP_ID</code> in <code>admin/.env</code> to enable the sign-in
              button.
            </div>
          )}

          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            or use a session token (local development)
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          <label className="mb-1.5 block text-xs font-medium text-slate-600">
            Session token
          </label>
          <input
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste a JWT minted with admin/scripts/mint-token.mjs"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
          {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
          <div className="mt-3">
            <Button className="w-full justify-center" onClick={useToken} loading={busy}>
              <KeyRound className="h-4 w-4" />
              Sign in with token
            </Button>
          </div>

          {hasLocalToken ? (
            <button
              className="mt-3 w-full text-center text-xs text-slate-500 underline"
              onClick={clearToken}
            >
              Clear stored token
            </button>
          ) : null}
        </div>

        <p className="mt-4 text-center text-xs text-slate-500">
          The admin role is enforced by the backend — this console only renders when{" "}
          <code>auth.me</code> returns an admin account.
        </p>
      </div>
    </div>
  );
}