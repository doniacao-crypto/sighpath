import { NextResponse } from "next/server";

import { canModerate } from "@/lib/accountRules";
import { db, ensureSchema } from "@/lib/server/db";
import { currentUser, newId } from "@/lib/server/auth";

export const runtime = "nodejs";

const MAX_MESSAGE_LENGTH = 4000;

/** Admins and mods send a message to any user. */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user || !canModerate(user.role)) {
    return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as {
    recipientId?: unknown;
    body?: unknown;
  } | null;
  const text = typeof body?.body === "string" ? body.body.trim() : "";
  if (typeof body?.recipientId !== "string" || text === "") {
    return NextResponse.json(
      { error: "Choose a user and write a message." },
      { status: 400 }
    );
  }
  if (text.length > MAX_MESSAGE_LENGTH) {
    return NextResponse.json(
      { error: "That message is too long." },
      { status: 400 }
    );
  }

  await ensureSchema();
  const recipient =
    await db()`SELECT id FROM users WHERE id = ${body.recipientId}`;
  if (recipient.length === 0) {
    return NextResponse.json({ error: "No such user." }, { status: 404 });
  }
  await db()`
    INSERT INTO messages (id, sender_id, recipient_id, body)
    VALUES (${newId()}, ${user.id}, ${body.recipientId}, ${text})`;
  return NextResponse.json({ ok: true });
}

/** The signed-in user's own messages, newest first. Reading them marks them read. */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in." }, { status: 401 });

  await ensureSchema();
  const rows = await db()`
    SELECT m.id, m.body, m.read_at, m.created_at, u.username AS sender
    FROM messages m JOIN users u ON u.id = m.sender_id
    WHERE m.recipient_id = ${user.id}
    ORDER BY m.created_at DESC`;
  await db()`UPDATE messages SET read_at = now()
    WHERE recipient_id = ${user.id} AND read_at IS NULL`;
  return NextResponse.json({ messages: rows });
}
