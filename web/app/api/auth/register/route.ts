import { NextResponse } from "next/server";

import {
  normaliseUsername,
  passwordProblem,
  usernameProblem,
} from "@/lib/accountRules";
import { ADMIN_USERNAME } from "@/lib/server/admin";
import { db, ensureSchema } from "@/lib/server/db";
import {
  SESSION_COOKIE,
  createSession,
  hashPassword,
  newId,
} from "@/lib/server/auth";

export const runtime = "nodejs";

/** Anyone can create a plain user account. The admin account is never created here. */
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
  const problem =
    usernameProblem(body.username) ?? passwordProblem(body.password);
  if (problem !== null)
    return NextResponse.json({ error: problem }, { status: 400 });

  const username = body.username.trim();
  if (normaliseUsername(username) === ADMIN_USERNAME) {
    return NextResponse.json(
      { error: "That username is reserved." },
      { status: 409 }
    );
  }

  await ensureSchema();
  const id = newId();
  const inserted = await db()`
    INSERT INTO users (id, username, username_key, password_hash, role)
    VALUES (${id}, ${username}, ${normaliseUsername(username)}, ${await hashPassword(body.password)}, 'user')
    ON CONFLICT (username_key) DO NOTHING
    RETURNING id`;
  if (inserted.length === 0) {
    return NextResponse.json(
      { error: "That username is already taken." },
      { status: 409 }
    );
  }

  const token = await createSession(id);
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
