import "server-only";

import {
  createHash,
  pbkdf2,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";

import { type AuthUser, isSuspended, parseRole } from "../accountRules";
import { db, ensureSchema } from "./db";

const PBKDF2_ITERATIONS = 310_000;
const SESSION_DAYS = 14;
export const SESSION_COOKIE = "sightpath_session";

function pbkdf2Async(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    pbkdf2(password, salt, PBKDF2_ITERATIONS, 32, "sha256", (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

/** A stored hash: "pbkdf2$<salt hex>$<hash hex>". */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await pbkdf2Async(password, salt);
  return `pbkdf2$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  stored: string
): Promise<boolean> {
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "pbkdf2" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await pbkdf2Async(password, Buffer.from(saltHex, "hex"));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Sessions are stored by a hash of the token, so a leaked table cannot be replayed. */
function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Start a session for the account and return the token to set in the cookie. */
export async function createSession(userId: string): Promise<string> {
  await ensureSchema();
  const token = randomBytes(32).toString("hex");
  const expires = new Date(
    Date.now() + SESSION_DAYS * 86_400_000
  ).toISOString();
  await db()`INSERT INTO sessions (token_hash, user_id, expires_at)
    VALUES (${tokenHash(token)}, ${userId}, ${expires})`;
  return token;
}

export async function endSession(token: string): Promise<void> {
  await ensureSchema();
  await db()`DELETE FROM sessions WHERE token_hash = ${tokenHash(token)}`;
}

/**
 * The account behind the session cookie, or null.
 *
 * A suspended account gets null: it cannot use the site at all. The login route is the one
 * place that tells a suspended person why they were refused, and when the suspension ends.
 */
export async function currentUser(): Promise<AuthUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  await ensureSchema();
  const rows = await db()`
    SELECT u.id, u.username, u.role, u.suspended_until
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${tokenHash(token)} AND s.expires_at > now()`;
  const row = rows[0];
  if (!row) return null;
  const suspendedUntil = row.suspended_until
    ? new Date(row.suspended_until as string)
    : null;
  if (isSuspended(suspendedUntil, new Date())) return null;
  return {
    id: row.id as string,
    username: row.username as string,
    role: parseRole(row.role),
    suspendedUntil: null,
  };
}

/** A fresh identifier for a row. */
export function newId(): string {
  return randomUUID();
}
