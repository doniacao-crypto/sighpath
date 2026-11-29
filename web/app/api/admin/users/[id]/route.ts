import { NextResponse } from "next/server";

import {
  canAdminister,
  parseRole,
  suspensionEnd,
  type DurationUnit,
} from "@/lib/accountRules";
import { db, ensureSchema } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";

export const runtime = "nodejs";

type Action =
  | { action: "setRole"; role: unknown }
  | { action: "suspend"; amount: unknown; unit: unknown }
  | { action: "unsuspend" }
  | { action: "delete" };

/**
 * Change one account: role, suspension, or delete. Admins only.
 *
 * An admin cannot change or delete their own account here, so the site always keeps at
 * least one admin who can act.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await currentUser();
  if (!actor || !canAdminister(actor.role)) {
    return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  }
  const { id } = await context.params;
  if (id === actor.id) {
    return NextResponse.json(
      { error: "Use another admin account for this." },
      { status: 400 }
    );
  }

  const body = (await request.json().catch(() => null)) as Action | null;
  if (!body || typeof body !== "object" || !("action" in body)) {
    return NextResponse.json({ error: "Say what to change." }, { status: 400 });
  }

  await ensureSchema();
  const sql = db();
  switch (body.action) {
    case "setRole": {
      let role;
      try {
        role = parseRole(body.role);
      } catch {
        return NextResponse.json({ error: "Unknown role." }, { status: 400 });
      }
      await sql`UPDATE users SET role = ${role} WHERE id = ${id}`;
      return NextResponse.json({ ok: true });
    }
    case "suspend": {
      const amount = typeof body.amount === "number" ? body.amount : NaN;
      const unit =
        body.unit === "days" || body.unit === "hours"
          ? (body.unit as DurationUnit)
          : null;
      const until =
        unit === null ? null : suspensionEnd(new Date(), amount, unit);
      if (until === null) {
        return NextResponse.json(
          { error: "Choose a whole number of hours or days." },
          { status: 400 }
        );
      }
      await sql`UPDATE users SET suspended_until = ${until.toISOString()} WHERE id = ${id}`;
      return NextResponse.json({
        ok: true,
        suspendedUntil: until.toISOString(),
      });
    }
    case "unsuspend":
      await sql`UPDATE users SET suspended_until = NULL WHERE id = ${id}`;
      return NextResponse.json({ ok: true });
    case "delete":
      await sql`DELETE FROM users WHERE id = ${id}`;
      return NextResponse.json({ ok: true });
    default:
      return NextResponse.json({ error: "Unknown change." }, { status: 400 });
  }
}
