/**
 * mysql2 does not understand the `ssl-mode` query parameter that Aiven and
 * similar providers bake into their service URIs (e.g.
 * `mysql://user:pass@host:3306/db?ssl-mode=REQUIRED`), so the option is
 * silently ignored and the connection stays unencrypted. This helper rewrites
 * that parameter into mysql2's native `ssl` JSON option.
 *
 * Mapping (matches Aiven's documented semantics):
 *  - DISABLED             -> no TLS (param removed)
 *  - PREFERRED / REQUIRED -> TLS without CA verification (encrypted, no pinning)
 *  - VERIFY_CA            -> TLS + verify certificate chain (needs CA trust)
 *  - VERIFY_IDENTITY      -> TLS + verify chain + hostname (needs CA trust)
 *
 * URIs without `ssl-mode` are returned unchanged.
 */
export function normalizeDatabaseUrl(raw: string | undefined | null): string {
  if (!raw) return "";
  if (!raw.includes("ssl-mode")) return raw;

  const url = new URL(raw);
  const sslMode = url.searchParams.get("ssl-mode");
  url.searchParams.delete("ssl-mode");
  if (!sslMode) return url.toString();
  if (sslMode === "DISABLED") return url.toString();

  const verifyCa = sslMode === "VERIFY_CA" || sslMode === "VERIFY_IDENTITY";
  url.searchParams.set("ssl", JSON.stringify({ rejectUnauthorized: verifyCa }));
  return url.toString();
}