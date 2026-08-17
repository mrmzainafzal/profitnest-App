import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import type { TRPCError } from "@trpc/server";
import { registerAuthRoutes } from "./authRoutes";
import { registerProofRoute } from "./proofs";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { ENV } from "./env";
import { verifyDatabaseConnection } from "../db";
import { sanitizeForLog } from "./log";

type TrpcErrorHandlerOptions = {
  error: TRPCError;
  path?: string;
};

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

function handleTrpcError(opts: TrpcErrorHandlerOptions) {
  const { error, path } = opts;

  // Skip logging for expected client errors; log everything else.
  const errorCode = error?.code ?? "UNKNOWN";
  if (errorCode === "UNAUTHORIZED" || errorCode === "FORBIDDEN" || errorCode === "BAD_REQUEST") {
    console.warn(`[trpc] ${errorCode} ${path ?? ""}: ${error.message}`);
    return;
  }

  console.error(`[trpc] ${errorCode} ${path ?? ""}: ${sanitizeForLog(error)}`);
}

async function startServer() {
  const app = express();
  const server = createServer(app);

  // Trust the first proxy hop (HTTPS termination and X-Forwarded-* headers
  // from hosting providers such as Render, Railway, Fly.io).
  app.set("trust proxy", 1);

  // Enable CORS for all routes. In production the allowed-origin whitelist
  // (CORS_ORIGINS) is enforced; origins outside it get no CORS headers, so
  // browsers refuse to read the response. When the whitelist is empty, the
  // request origin is reflected (development default).
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const allowed = ENV.corsOrigins.length === 0 || ENV.corsOrigins.includes(origin);
      if (allowed) {
        res.header("Access-Control-Allow-Origin", origin);
        res.header("Access-Control-Allow-Credentials", "true");
      }
    }
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.header(
      "Access-Control-Allow-Headers",
      "Origin, X-Requested-With, Content-Type, Accept, Authorization",
    );

    // Handle preflight requests
    if (req.method === "OPTIONS") {
      res.sendStatus(200);
      return;
    }
    next();
  });

  // Production request logging: method, path, status, duration.
  // Never logs headers, bodies, or cookies.
  if (ENV.isProduction) {
    app.use((req, res, next) => {
      const startedAt = Date.now();
      res.on("finish", () => {
        console.log(
          `[req] ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - startedAt}ms`,
        );
      });
      next();
    });
  }

  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  registerStorageProxy(app);
  registerProofRoute(app);
  registerAuthRoutes(app);

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
      onError: handleTrpcError,
    }),
  );

  const preferredPort = parseInt(process.env.PORT ?? "3000", 10) || 3000;

  if (ENV.isProduction) {
    // Production: bind exactly to the host-provided PORT on 0.0.0.0.
    // Hosting platforms expect the server to listen on the assigned port;
    // port scanning must not re-bind to a different one.
    server.listen(preferredPort, "0.0.0.0", () => {
      console.log(`[api] production server listening on 0.0.0.0:${preferredPort} (NODE_ENV=production)`);
    });
  } else {
    const port = await findAvailablePort(preferredPort);

    if (port !== preferredPort) {
      console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
    }

    server.listen(port, "0.0.0.0", () => {
      console.log(`[api] server listening on port ${port}`);
    });
  }

  // Startup database connectivity check (non-fatal; requests will retry lazily).
  if (ENV.databaseUrl) {
    const result = await verifyDatabaseConnection();
    if (result.ok) {
      console.log("[database] Connection verified (SELECT 1 OK)");
    } else {
      console.error(
        `[database] Connection check failed: ${result.message} — verify DATABASE_URL credentials and network access`,
      );
    }
  } else {
    console.warn("[database] DATABASE_URL is not set — database features will be unavailable");
  }
}

startServer().catch((error) => {
  console.error("[api] Fatal startup error:", sanitizeForLog(error));
  process.exit(1);
});