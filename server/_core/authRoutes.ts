/**
 * Standalone email/password auth (no external OAuth provider).
 *
 * Routes:
 *   POST /api/auth/register       create an account (rate limited per IP)
 *   POST /api/auth/login          verify credentials, issue session (rate limited per IP)
 *   POST /api/auth/change-password  update the account password (authenticated)
 *   POST /api/auth/logout         clear the session cookie
 *   GET  /api/auth/me             current user from cookie or Bearer token
 *   POST /api/auth/session        set the session cookie from a Bearer token
 *
 * Sessions are HS256 JWTs signed with JWT_SECRET. Web clients use the
 * session cookie; native clients store the returned token and send it as a
 * Bearer header.
 */
import { COOKIE_NAME, ONE_YEAR_MS } from "../../shared/const.js";
import type { Express, Request, Response } from "express";
import { z } from "zod";
import type { User } from "../../drizzle/schema";
import * as db from "../db";
import { getClientIp } from "./context";
import { getSessionCookieOptions } from "./cookies";
import { hashPassword, verifyPassword } from "./password";
import { rateLimitHit } from "./rateLimit";
import { sdk } from "./sdk";

/** openId prefix for local email/password accounts: `local:<lowercased-email>`. */
export const LOCAL_OPENID_PREFIX = "local:";

const PASSWORD_MIN = 8;
/** bcrypt only uses the first 72 bytes of the password. */
const PASSWORD_MAX = 72;

const emailSchema = z.string().max(320).pipe(z.email());

const credentialsSchema = z.object({
  email: emailSchema,
  password: z.string().min(PASSWORD_MIN, "Password must be at least 8 characters").max(PASSWORD_MAX),
});

const registerSchema = credentialsSchema.extend({
  name: z.string().trim().min(1).max(200).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(PASSWORD_MAX),
  newPassword: z.string().min(PASSWORD_MIN, "New password must be at least 8 characters").max(PASSWORD_MAX),
});

const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_LIMIT = 10;
const REGISTER_WINDOW_MS = 60 * 60_000;
const REGISTER_LIMIT = 10;
const CHANGE_PASSWORD_WINDOW_MS = 15 * 60_000;
const CHANGE_PASSWORD_LIMIT = 10;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function buildUserResponse(user: User) {
  return {
    id: user.id,
    openId: user.openId,
    name: user.name,
    email: user.email,
    emailVerified: user.emailVerified,
    loginMethod: user.loginMethod,
    role: user.role,
    lastSignedIn: user.lastSignedIn.toISOString(),
  };
}

function firstIssue(parsed: z.ZodError): string {
  return parsed.issues[0]?.message ?? "Invalid input";
}

function tooManyRequests(res: Response) {
  res.status(429).json({ error: "Too many attempts — please try again later." });
}

export function registerAuthRoutes(app: Express) {
  app.post("/api/auth/register", async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (rateLimitHit(`auth:register:${ip}`, REGISTER_LIMIT, REGISTER_WINDOW_MS)) {
      tooManyRequests(res);
      return;
    }

    const parsed = registerSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: firstIssue(parsed.error) });
      return;
    }

    const email = normalizeEmail(parsed.data.email);
    const openId = `${LOCAL_OPENID_PREFIX}${email}`;

    try {
      const existing = await db.getUserByEmail(email);
      if (existing) {
        res.status(409).json({ error: "An account with this email already exists" });
        return;
      }

      const passwordHash = await hashPassword(parsed.data.password);
      const user = await db.createUser({
        openId,
        name: parsed.data.name ?? null,
        email,
        emailVerified: true,
        passwordHash,
        loginMethod: "password",
        lastSignedIn: new Date(),
      });

      if (!user) {
        res.status(500).json({ error: "Failed to create account" });
        return;
      }

      const token = await sdk.signSession(user);
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: ONE_YEAR_MS });

      res.status(201).json({ token, user: buildUserResponse(user) });
    } catch (error) {
      console.error("[Auth] Register failed:", error);
      // Duplicate openId (race between the email check and the insert).
      res.status(409).json({ error: "An account with this email already exists" });
    }
  });

  app.post("/api/auth/login", async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (rateLimitHit(`auth:login:${ip}`, LOGIN_LIMIT, LOGIN_WINDOW_MS)) {
      tooManyRequests(res);
      return;
    }

    const parsed = credentialsSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: firstIssue(parsed.error) });
      return;
    }

    const email = normalizeEmail(parsed.data.email);

    try {
      const user = await db.getUserByEmail(email);
      if (!user?.passwordHash) {
        res.status(401).json({ error: "Invalid email or password" });
        return;
      }

      const valid = await verifyPassword(parsed.data.password, user.passwordHash);
      if (!valid) {
        res.status(401).json({ error: "Invalid email or password" });
        return;
      }

      await db.upsertUser({
        openId: user.openId,
        lastSignedIn: new Date(),
      });

      const token = await sdk.signSession(user);
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: ONE_YEAR_MS });

      res.json({ token, user: buildUserResponse(user) });
    } catch (error) {
      console.error("[Auth] Login failed:", error);
      res.status(500).json({ error: "Login failed" });
    }
  });

  app.post("/api/auth/change-password", async (req: Request, res: Response) => {
    let user: User;
    try {
      user = await sdk.authenticateRequest(req);
    } catch (error) {
      res.status(401).json({ error: "Not authenticated" });
      return;
    }

    if (rateLimitHit(`auth:change-password:u:${user.id}`, CHANGE_PASSWORD_LIMIT, CHANGE_PASSWORD_WINDOW_MS)) {
      tooManyRequests(res);
      return;
    }

    const parsed = changePasswordSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: firstIssue(parsed.error) });
      return;
    }

    try {
      if (!user.passwordHash) {
        res.status(400).json({ error: "This account does not have a password" });
        return;
      }

      const currentOk = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
      if (!currentOk) {
        res.status(401).json({ error: "Current password is incorrect" });
        return;
      }

      const newHash = await hashPassword(parsed.data.newPassword);
      await db.updateUserPasswordHash(user.id, newHash);

      res.json({ success: true });
    } catch (error) {
      console.error("[Auth] Change password failed:", error);
      res.status(500).json({ error: "Change password failed" });
    }
  });

  app.post("/api/auth/logout", (req: Request, res: Response) => {
    const cookieOptions = getSessionCookieOptions(req);
    res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
    res.json({ success: true });
  });

  // Get the current authenticated user - works with cookie (web) or Bearer token (mobile).
  app.get("/api/auth/me", async (req: Request, res: Response) => {
    try {
      const user = await sdk.authenticateRequest(req);
      res.json({ user: buildUserResponse(user) });
    } catch (error) {
      res.status(401).json({ error: "Not authenticated", user: null });
    }
  });

  // Set the session cookie from a Bearer token (web preview flows that
  // receive the token out-of-band, e.g. iframe postMessage).
  app.post("/api/auth/session", async (req: Request, res: Response) => {
    try {
      const user = await sdk.authenticateRequest(req);

      const authHeader = req.headers.authorization || req.headers.Authorization;
      if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
        res.status(400).json({ error: "Bearer token required" });
        return;
      }
      const token = authHeader.slice("Bearer ".length).trim();

      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: ONE_YEAR_MS });

      res.json({ success: true, user: buildUserResponse(user) });
    } catch (error) {
      res.status(401).json({ error: "Invalid token" });
    }
  });
}