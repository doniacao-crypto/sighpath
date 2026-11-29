import "server-only";

import { db, ensureSchema } from "./db";
import { newId } from "./auth";

/** The one fixed admin username. Nobody else can register it. */
export const ADMIN_USERNAME = "admin";

/**
 * The admin password is the ADMIN_PASSWORD environment variable, set in Vercel. It is never
 * stored in code or in the database. If it is not set, the admin cannot sign in.
 */
export function adminPassword(): string | null {
  const value = process.env.ADMIN_PASSWORD;
  return value && value.length > 0 ? value : null;
}

/**
 * The admin account's id, creating the row on first use. The row is always role 'admin'.
 * Its password_hash is not used: the password is checked against ADMIN_PASSWORD directly.
 */
export async function ensureAdminAccount(): Promise<string> {
  await ensureSchema();
  const sql = db();
  const existing =
    await sql`SELECT id FROM users WHERE username_key = ${ADMIN_USERNAME}`;
  if (existing.length > 0) {
    const id = existing[0].id as string;
    await sql`UPDATE users SET role = 'admin' WHERE id = ${id}`;
    return id;
  }
  const id = newId();
  await sql`
    INSERT INTO users (id, username, username_key, password_hash, role)
    VALUES (${id}, ${ADMIN_USERNAME}, ${ADMIN_USERNAME}, '-', 'admin')`;
  return id;
}
