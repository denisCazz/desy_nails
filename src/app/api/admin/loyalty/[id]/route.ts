import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { unauthorizedIfGuest } from "@/lib/admin-api";
import { getDb } from "@/lib/db";
import { loyaltyCards } from "@/lib/db/schema";
import { adjustStamps, redeemReward } from "@/lib/loyalty";

const schema = z.object({ action: z.enum(["stamp", "unstamp", "redeem"]) });

export async function PATCH(request: Request, context: RouteContext<"/api/admin/loyalty/[id]">) {
  const denied = await unauthorizedIfGuest();
  if (denied) return denied;
  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Azione non valida" }, { status: 400 });

  const db = getDb();
  const [card] = await db.select().from(loyaltyCards).where(eq(loyaltyCards.id, id));
  if (!card) return NextResponse.json({ error: "Tessera non trovata" }, { status: 404 });

  if (parsed.data.action === "stamp") await adjustStamps(id, 1, "manual");
  if (parsed.data.action === "unstamp") {
    if (card.stamps === 0) return NextResponse.json({ error: "Nessun timbro da togliere" }, { status: 400 });
    await adjustStamps(id, -1, "manual");
  }
  if (parsed.data.action === "redeem" && !(await redeemReward(id))) {
    return NextResponse.json({ error: "Timbri insufficienti per il premio" }, { status: 400 });
  }
  const [updated] = await db.select().from(loyaltyCards).where(eq(loyaltyCards.id, id));
  return NextResponse.json({ ok: true, card: updated });
}

export async function DELETE(_request: Request, context: RouteContext<"/api/admin/loyalty/[id]">) {
  const denied = await unauthorizedIfGuest();
  if (denied) return denied;
  const { id } = await context.params;
  await getDb().delete(loyaltyCards).where(eq(loyaltyCards.id, id));
  return NextResponse.json({ ok: true });
}
