/**
 * Authorized payment-proof access.
 *
 * `GET /api/proofs/*` serves a stored payment-proof screenshot (via a
 * presigned redirect) ONLY to the deposit owner or an admin. The storage
 * credentials stay server-side — clients only ever see a 307 to a short-lived
 * signed URL, and arbitrary keys return 403 (or 401 when unauthenticated).
 */
import type { Express } from "express";
import { sdk } from "./sdk";
import { canAccessProofKey } from "../features";
import { storageGetSignedUrl } from "../storage";

export function registerProofRoute(app: Express) {
  app.get("/api/proofs/*", async (req, res) => {
    const key = String((req.params as Record<string, string>)[0] ?? "").trim();
    if (!key) {
      res.status(400).json({ error: "Missing proof key" });
      return;
    }

    let user;
    try {
      user = await sdk.authenticateRequest(req);
    } catch (error) {
      res.status(401).json({ error: "Authentication required to view payment proofs" });
      return;
    }

    try {
      const access = await canAccessProofKey(user.id, key);
      if (!access) {
        res.status(403).json({ error: "You are not allowed to view this payment proof" });
        return;
      }
    } catch (error) {
      console.error("[Proofs] access check failed:", error);
      res.status(500).json({ error: "Proof access check failed" });
      return;
    }

    try {
      const signedUrl = await storageGetSignedUrl(key);
      res.set("Cache-Control", "no-store");
      res.redirect(307, signedUrl);
    } catch (error) {
      console.error("[Proofs] storage error:", error);
      res.status(502).json({ error: "Proof storage is unavailable" });
    }
  });
}