import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { Express } from "express";
import { ENV } from "./env";
import { getLocalStorageDir, resolveLocalKey, storageContentTypeFor } from "../storage";

export function registerStorageProxy(app: Express) {
  app.get("/manus-storage/*", async (req, res) => {
    const key = (req.params as Record<string, string>)[0];
    if (!key) {
      res.status(400).send("Missing storage key");
      return;
    }

    // Development/test fallback: no Forge credentials configured.
    if (!ENV.isProduction && (!ENV.forgeApiUrl || !ENV.forgeApiKey)) {
      const filePath = resolveLocalKey(key);
      if (!filePath || !existsSync(filePath)) {
        res.status(404).send("Storage object not found");
        return;
      }
      try {
        const data = await readFile(filePath);
        res.set("Cache-Control", "no-store");
        res.set("Content-Type", storageContentTypeFor(key));
        res.send(data);
      } catch (err) {
        console.error("[StorageProxy] local read failed:", err);
        res.status(502).send("Storage proxy error");
      }
      return;
    }

    if (!ENV.forgeApiUrl || !ENV.forgeApiKey) {
      res.status(500).send("Storage proxy not configured");
      return;
    }

    try {
      const forgeUrl = new URL(
        "v1/storage/presign/get",
        ENV.forgeApiUrl.replace(/\/+$/, "") + "/",
      );
      forgeUrl.searchParams.set("path", key);

      const forgeResp = await fetch(forgeUrl, {
        headers: { Authorization: `Bearer ${ENV.forgeApiKey}` },
      });

      if (!forgeResp.ok) {
        const body = await forgeResp.text().catch(() => "");
        console.error(`[StorageProxy] forge error: ${forgeResp.status} ${body}`);
        res.status(502).send("Storage backend error");
        return;
      }

      const { url } = (await forgeResp.json()) as { url: string };
      if (!url) {
        res.status(502).send("Empty signed URL from backend");
        return;
      }

      res.set("Cache-Control", "no-store");
      res.redirect(307, url);
    } catch (err) {
      console.error("[StorageProxy] failed:", err);
      res.status(502).send("Storage proxy error");
    }
  });
}
