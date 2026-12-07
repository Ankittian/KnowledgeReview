import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, lt, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { loginSessions, refreshTokens, roles, users } from "@/db/schema";
import { accessCookie, ACCESS_COOKIE, authConfig, clearedCookie, newRefreshToken, REFRESH_COOKIE, refreshCookie, sha256, signAccessToken, verifyAccessToken } from "./tokens";
import type { Role, Session, SessionUser } from "./types";

export type { Role, Session, SessionUser } from "./types";

/**
 * Login = a `login_sessions` row (the login session, id = JWT `sid`) + a short-lived access JWT (cookie `kr_access`)
 * + a rotating opaque refresh token (cookie `kr_refresh`, stored hashed in `refresh_tokens`).
 * The proxy (proxy.ts) renews the access token from the refresh token; server components only read cookies.
 */
export async function createSession(userId: string): Promise<string> {
  const db = await getDb();
  const cfg = authConfig();
  const [u] = await db
    .select({ id: users.id, username: users.username, displayName: users.displayName, department: users.department, primaryModule: users.primaryModule, role: roles.name })
    .from(users)
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(eq(users.id, userId));
  if (!u) throw new Error("createSession: unknown user");

  // Housekeeping: drop sessions past their absolute expiry, or idle past the refresh window (cascades to refresh_tokens).
  const now = new Date();
  await db.delete(loginSessions).where(
    or(
      lt(loginSessions.expiresAt, now),
      sql`not exists (select 1 from ${refreshTokens} where ${refreshTokens.sessionId} = ${loginSessions.id} and ${refreshTokens.idleExpiresAt} > ${now.toISOString()}::timestamptz)`, // raw sql`` doesn't encode Dates; pass ISO
    ),
  );

  const sid = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + cfg.refreshDays * 86400_000);
  const idleExpiresAt = new Date(Math.min(expiresAt.getTime(), Date.now() + cfg.idleDays * 86400_000));
  await db.insert(loginSessions).values({ id: sid, userId, expiresAt });
  const rt = newRefreshToken();
  await db.insert(refreshTokens).values({ id: rt.id, sessionId: sid, idleExpiresAt });

  const user: SessionUser = { id: u.id, username: u.username, displayName: u.displayName, department: u.department, primaryModule: u.primaryModule, role: u.role as Role };
  const jar = await cookies();
  jar.set(accessCookie(await signAccessToken(user, sid)));
  jar.set(refreshCookie(rt.token, idleExpiresAt));
  return sid;
}

/** Current login, from the verified access token (no database call). Cached per request. */
export const getSession = cache(async (): Promise<Session | null> => {
  const jar = await cookies();
  const v = await verifyAccessToken(jar.get(ACCESS_COOKIE)?.value);
  return v ? { sessionId: v.sid, user: v.user } : null;
});

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const db = await getDb();
  const fromAccess = (await verifyAccessToken(jar.get(ACCESS_COOKIE)?.value))?.sid;
  const refresh = jar.get(REFRESH_COOKIE)?.value;
  const fromRefresh = !fromAccess && refresh ? (await db.select({ sid: refreshTokens.sessionId }).from(refreshTokens).where(eq(refreshTokens.id, sha256(refresh))))[0]?.sid : undefined;
  const sid = fromAccess ?? fromRefresh;
  if (sid) await db.delete(loginSessions).where(eq(loginSessions.id, sid)); // cascades to refresh_tokens
  jar.set(clearedCookie(ACCESS_COOKIE));
  jar.set(clearedCookie(REFRESH_COOKIE));
}

export async function revokeUserSessions(userId: string): Promise<void> {
  const db = await getDb();
  await db.delete(loginSessions).where(eq(loginSessions.userId, userId)); // cascades to refresh_tokens
}

/** Signs the user out everywhere except the login session `keepSessionId` (used after a password change). */
export async function revokeOtherSessions(userId: string, keepSessionId: string): Promise<void> {
  const db = await getDb();
  await db.delete(loginSessions).where(and(eq(loginSessions.userId, userId), ne(loginSessions.id, keepSessionId)));
}

export async function requireUser(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

/**
 * Role gate. Unlike requireUser (which trusts the access token for up to ACCESS_TOKEN_MINUTES), this re-checks the
 * database, so disabling a user, changing a role or revoking a session locks them out of admin screens at once.
 */
export async function requireRole(allowed: Role[]): Promise<Session> {
  const s = await requireUser();
  const db = await getDb();
  const [live] = await db
    .select({ role: roles.name, status: users.status })
    .from(loginSessions)
    .innerJoin(users, eq(users.id, loginSessions.userId))
    .innerJoin(roles, eq(roles.id, users.roleId))
    .where(and(eq(loginSessions.id, s.sessionId), eq(users.id, s.user.id)));
  if (!live || live.status !== "active") redirect("/login");
  const liveRole = live.role as Role;
  if (!allowed.includes(liveRole)) redirect(liveRole === "customer" ? "/chat" : "/today");
  return { sessionId: s.sessionId, user: { ...s.user, role: liveRole } };
}

/**
 * For every app page except chat, account and profile: signed in, and not a customer. Customers are chat-only, so they
 * are sent to /chat. Uses the access token's role (live role changes apply on the next token refresh).
 */
export async function requireMember(): Promise<Session> {
  const s = await requireUser();
  if (s.user.role === "customer") redirect("/chat");
  return s;
}

export const canReview = (role: Role) => role === "admin";
