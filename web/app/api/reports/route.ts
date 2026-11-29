import { NextResponse } from "next/server";

import { canModerate } from "@/lib/accountRules";
import { db, ensureSchema } from "@/lib/server/db";
import { currentUser, newId } from "@/lib/server/auth";

export const runtime = "nodejs";

const MAX_REPORT_LENGTH = 4000;

/** Any signed-in user files a report. */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user)
    return NextResponse.json({ error: "Sign in to report." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as {
    body?: unknown;
  } | null;
  const text = typeof body?.body === "string" ? body.body.trim() : "";
  if (text === "")
    return NextResponse.json(
      { error: "Write what you want to report." },
      { status: 400 }
    );
  if (text.length > MAX_REPORT_LENGTH) {
    return NextResponse.json(
      { error: "That report is too long." },
      { status: 400 }
    );
  }

  await ensureSchema();
  await db()`INSERT INTO reports (id, reporter_id, body) VALUES (${newId()}, ${user.id}, ${text})`;
  return NextResponse.json({ ok: true });
}

/** Admins and mods read every open report, with who filed it. */
export async function GET() {
  const user = await currentUser();
  if (!user || !canModerate(user.role)) {
    return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  }

  await ensureSchema();
  const rows = await db()`
    SELECT r.id, r.body, r.status, r.created_at, u.username AS reporter
    FROM reports r JOIN users u ON u.id = r.reporter_id
    ORDER BY r.created_at DESC`;
  return NextResponse.json({ reports: rows });
}
