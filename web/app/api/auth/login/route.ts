import { NextResponse } from "next/server";

import { normaliseUsername, suspensionMessage } from "@/lib/accountRules";
import {
  ADMIN_USERNAME,
  adminPassword,
  ensureAdminAccount,
} from "@/lib/server/admin";
import { db, ensureSchema } from "@/lib/server/db";
import {
  SESSION_COOKIE,
  createSession,
  verifyPassword,
} from "@/lib/server/auth";

export const runtime = "nodejs";

const WRONG_CREDENTIALS = "That username and password do not match.";

function sessionResponse(token: string) {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    path: "/",
    maxAge: 14 * 86_400,
  });
  return response;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    username?: unknown;
    password?: unknown;
  } | null;
  if (
    typeof body?.username !== "string" ||
    typeof body?.password !== "string"
  ) {
    return NextResponse.json(
      { error: "A username and password are needed." },
      { status: 400 }
    );
  }

  const key = normaliseUsername(body.username);

  // The admin signs in with the ADMIN_PASSWORD secret, not a stored hash.
  if (key === ADMIN_USERNAME) {
    const expected = adminPassword();
    if (expected === null || body.password !== expected) {
      return NextResponse.json({ error: WRONG_CREDENTIALS }, { status: 401 });
    }
    const adminId = await ensureAdminAccount();
    return sessionResponse(await createSession(adminId));
  }

  await ensureSchema();
  const rows = await db()`
    SELECT id, password_hash, suspended_until
    FROM users WHERE username_key = ${key}`;
  const row = rows[0];

  // The same message for an unknown user and a wrong password, so the form does not reveal
  // which usernames exist.
  if (
    !row ||
    !(await verifyPassword(body.password, row.password_hash as string))
  ) {
    return NextResponse.json({ error: WRONG_CREDENTIALS }, { status: 401 });
  }

  const now = new Date();
  const suspendedUntil = row.suspended_until
    ? new Date(row.suspended_until as string)
    : null;
  if (suspendedUntil !== null && suspendedUntil > now) {
    return NextResponse.json(
      {
        error: suspensionMessage(suspendedUntil, now),
        suspendedUntil: suspendedUntil.toISOString(),
      },
      { status: 403 }
    );
  }

  return sessionResponse(await createSession(row.id as string));
}
