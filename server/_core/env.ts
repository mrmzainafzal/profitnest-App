export const ENV = {
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  isProduction: process.env.NODE_ENV === "production",
  /**
   * S3-compatible object storage (AWS S3, Cloudflare R2, Backblaze B2,
   * MinIO, ...) used for user-uploaded payment proofs. Credentials stay
   * server-side; clients only ever receive short-lived presigned GET URLs.
   */
  s3Bucket: process.env.S3_BUCKET ?? "",
  s3Region: process.env.S3_REGION ?? "",
  s3Endpoint: process.env.S3_ENDPOINT ?? "",
  s3AccessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
  s3SecretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
  s3ForcePathStyle: (process.env.S3_FORCE_PATH_STYLE ?? "").toLowerCase() === "true",
  /**
   * Optional comma-separated list of allowed browser origins for
   * credentialed CORS requests (e.g. the admin dashboard). When set,
   * requests from any other Origin are rejected. When empty, all origins
   * are allowed (dev default).
   */
  corsOrigins: (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
};