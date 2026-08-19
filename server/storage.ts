// Storage helpers: S3-compatible object storage for production
// (AWS S3, Cloudflare R2, Backblaze B2, MinIO, ...) or a local filesystem
// fallback for development/test environments that have no S3 credentials
// (NODE_ENV !== "production").
// Uploads go server-side directly to S3 (credentials never leave the server).
// Downloads return /manus-storage/{key} paths; the proxy + /api/proofs/*
// route redirect to a short-lived presigned GET URL in production, or read
// the local .storage directory in development.

import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join, normalize, resolve, sep } from "node:path";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ENV } from "./_core/env";

/** How long the presigned proof URLs stay valid (seconds). */
const SIGNED_URL_EXPIRES_IN = 15 * 60;

export function storageConfigAvailable() {
  return Boolean(
    ENV.s3Bucket &&
      ENV.s3Region &&
      ENV.s3AccessKeyId &&
      ENV.s3SecretAccessKey,
  );
}

function missingS3ConfigError(): Error {
  return new Error(
    "Storage config missing: set S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY (plus S3_ENDPOINT and S3_FORCE_PATH_STYLE=true for Cloudflare R2 / Backblaze B2 / MinIO)",
  );
}

let s3Client: S3Client | null = null;

function getS3Client(): S3Client {
  if (!s3Client) {
    s3Client = new S3Client({
      region: ENV.s3Region,
      endpoint: ENV.s3Endpoint || undefined,
      forcePathStyle: ENV.s3ForcePathStyle,
      credentials: {
        accessKeyId: ENV.s3AccessKeyId,
        secretAccessKey: ENV.s3SecretAccessKey,
      },
    });
  }
  return s3Client;
}

function normalizeKey(relKey: string): string {
  return relKey.replace(/^\/+/, "");
}

function appendHashSuffix(relKey: string): string {
  const hash = randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}

/** Absolute path of the local fallback storage directory. */
export function getLocalStorageDir(): string {
  return resolve(process.cwd(), ".storage");
}

/** Resolve a relative storage key against the local directory (traversal-safe). */
export function resolveLocalKey(relKey: string): string | null {
  const root = getLocalStorageDir();
  const candidate = resolve(root, normalizeKey(relKey));
  if (candidate !== root && !candidate.startsWith(root + sep)) {
    return null;
  }
  return candidate;
}

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".json": "application/json",
};

function contentTypeFor(key: string): string {
  const ext = normalize(key).toLowerCase();
  const idx = ext.lastIndexOf(".");
  return MIME_BY_EXT[idx >= 0 ? ext.slice(idx) : ""] ?? "application/octet-stream";
}

async function writeLocalFallback(key: string, data: Buffer | Uint8Array | string) {
  const filePath = resolveLocalKey(key);
  if (!filePath) {
    throw new Error(`Invalid storage key: ${key}`);
  }
  const root = getLocalStorageDir();
  if (!existsSync(root)) {
    mkdirSync(root, { recursive: true });
  }
  const parent = join(filePath, "..");
  if (!existsSync(parent)) {
    mkdirSync(parent, { recursive: true });
  }
  await writeFile(filePath, data);
}

export async function storagePut(
  relKey: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream",
): Promise<{ key: string; url: string }> {
  const key = appendHashSuffix(normalizeKey(relKey));

  if (!storageConfigAvailable()) {
    if (ENV.isProduction) {
      throw missingS3ConfigError();
    }
    await writeLocalFallback(key, data);
    return { key, url: `/manus-storage/${key}` };
  }

  await getS3Client().send(
    new PutObjectCommand({
      Bucket: ENV.s3Bucket,
      Key: key,
      Body: data,
      ContentType: contentType,
    }),
  );

  return { key, url: `/manus-storage/${key}` };
}

export async function storageGet(relKey: string): Promise<{ key: string; url: string }> {
  const key = normalizeKey(relKey);
  return { key, url: `/manus-storage/${key}` };
}

export async function storageGetSignedUrl(relKey: string): Promise<string> {
  const key = normalizeKey(relKey);

  if (!storageConfigAvailable()) {
    if (ENV.isProduction) {
      throw missingS3ConfigError();
    }
    return `/manus-storage/${key}`;
  }

  const url = await getSignedUrl(
    getS3Client(),
    new GetObjectCommand({
      Bucket: ENV.s3Bucket,
      Key: key,
    }),
    { expiresIn: SIGNED_URL_EXPIRES_IN },
  );
  return url;
}

export { contentTypeFor as storageContentTypeFor };