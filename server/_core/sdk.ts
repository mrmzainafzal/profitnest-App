import { COOKIE_NAME, ONE_YEAR_MS } from "../../shared/const.js";
import { ForbiddenError } from "../../shared/_core/errors.js";
import { parse as parseCookieHeader } from "cookie";
import type { Request } from "express";
import { SignJWT, jwtVerify } from "jose";
import type { User } from "../../drizzle/schema";
import * as db from "../db";
import { ENV } from "./env";

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

/**
 * Session contents carried in the signed JWT. Sessions are verified entirely
 * locally (HS256 with JWT_SECRET); the resolved user is loaded from the
 * database on every request so role changes take effect immediately.
 */
export type SessionPayload = {
  userId: number;
  openId: string;
  name: string;
};

class SDKServer {
  private parseCookies(cookieHeader: string | undefined) {
    if (!cookieHeader) {
      return new Map<string, string>();
    }

    const parsed = parseCookieHeader(cookieHeader);
    return new Map(Object.entries(parsed));
  }

  private getSessionSecret() {
    const secret = ENV.cookieSecret;
    if (!secret) {
      throw new Error("JWT_SECRET is not configured");
    }
    return new TextEncoder().encode(secret);
  }

  /**
   * Sign a session token for an authenticated user.
   */
  async signSession(
    user: Pick<User, "id" | "openId" | "name">,
    options: { expiresInMs?: number; name?: string } = {},
  ): Promise<string> {
    const issuedAt = Date.now();
    const expiresInMs = options.expiresInMs ?? ONE_YEAR_MS;
    const expirationSeconds = Math.floor((issuedAt + expiresInMs) / 1000);

    return new SignJWT({
      userId: user.id,
      openId: user.openId,
      name: options.name ?? user.name ?? "",
    })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setExpirationTime(expirationSeconds)
      .sign(this.getSessionSecret());
  }

  /**
   * Verify a session token. Returns the session payload, or null when the
   * token is missing, malformed, expired, or signed with a different secret.
   */
  async verifySession(
    cookieValue: string | undefined | null,
  ): Promise<SessionPayload | null> {
    if (!cookieValue) {
      return null;
    }

    try {
      const { payload } = await jwtVerify(cookieValue, this.getSessionSecret(), {
        algorithms: ["HS256"],
      });
      const { userId, openId, name } = payload as Record<string, unknown>;

      if (typeof userId !== "number" || !isNonEmptyString(openId) || !isNonEmptyString(name)) {
        console.warn("[Auth] Session payload missing required fields");
        return null;
      }

      return {
        userId,
        openId,
        name,
      };
    } catch (error) {
      console.warn("[Auth] Session verification failed", String(error));
      return null;
    }
  }

  /**
   * Resolve the current request's user from a Bearer token or the session
   * cookie. Throws ForbiddenError when unauthenticated or the user no longer
   * exists. The user row is refreshed from the database on every request.
   */
  async authenticateRequest(req: Request): Promise<User> {
    const authHeader = req.headers.authorization || req.headers.Authorization;
    let token: string | undefined;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      token = authHeader.slice("Bearer ".length).trim();
    }

    const cookies = this.parseCookies(req.headers.cookie);
    const session = await this.verifySession(token || cookies.get(COOKIE_NAME));

    if (!session) {
      throw ForbiddenError("Invalid session token");
    }

    const user = await db.getUserById(session.userId);
    if (!user) {
      throw ForbiddenError("User not found");
    }

    try {
      await db.upsertUser({
        openId: user.openId,
        lastSignedIn: new Date(),
      });
    } catch (error) {
      // Best-effort: a failed lastSignedIn refresh must not break the request.
      console.warn("[Auth] Failed to refresh lastSignedIn:", error);
    }

    return user;
  }
}

export const sdk = new SDKServer();