import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { Express } from "express";
import { ENV } from "./env";
import {
  resolveLocalKey,
  storageConfigAvailable,
  storageContentTypeFor,
  storageGetSignedUrl,
} from "../storage";

export function registerStorageProxy(app: Express) {
  app.get("/manus-storage/*", async (req, res) => {
    const key = (req.params as Record<string, string>)[0];
    if (!key) {
      res.status(400).send("Missing storage key");
      return;
    }

    // Development/test fallback: no S3 credentials configured.
    if (!ENV.isProduction && !storageConfigAvailable()) {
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

    if (!storageConfigAvailable()) {
      res.status(500).send("Storage proxy not configured");
      return;
    }

    try {
      const signedUrl = await storageGetSignedUrl(key);
      res.set("Cache-Control", "no-store");
      res.redirect(307, signedUrl);
    } catch (err) {
      console.error("[StorageProxy] failed:", err);
      res.status(502).send("Storage proxy error");
    }
  });
}