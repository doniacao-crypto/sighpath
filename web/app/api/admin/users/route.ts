import { NextResponse } from "next/server";

import { canModerate } from "@/lib/accountRules";
import { db, ensureSchema } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";

export const runtime = "nodejs";

/**
 * Every account, for the admin screen and the message recipient list. Mods and admins can
 * read it; only admins change anything (see [id]/route.ts).
 */
export async function GET() {
  const user = await currentUser();
  if (!user || !canModerate(user.role)) {
    return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  }

  await ensureSchema();
  const rows = await db()`
    SELECT id, username, role, suspended_until, created_at
    FROM users ORDER BY username_key`;
  return NextResponse.json({ users: rows });
}
