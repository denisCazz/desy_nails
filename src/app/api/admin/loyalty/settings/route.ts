import { NextResponse } from "next/server";
import { z } from "zod";
import { unauthorizedIfGuest } from "@/lib/admin-api";
import { getDb } from "@/lib/db";
import { loyaltyCards } from "@/lib/db/schema";
import { getLoyaltySettings, touchCards } from "@/lib/loyalty";
import { setSetting } from "@/lib/settings";

const schema = z.object({
  goal: z.number().int().min(2).max(20),
  reward: z.string().trim().min(3).max(120),
  refillDays: z.number().int().min(0).max(120),
});

export async function PUT(request: Request) {
  const denied = await unauthorizedIfGuest();
  if (denied) return denied;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Valori non validi" }, { status: 400 });

  const before = await getLoyaltySettings();
  await setSetting("loyalty_goal", String(parsed.data.goal));
  await setSetting("loyalty_reward", parsed.data.reward);
  await setSetting("loyalty_refill_days", String(parsed.data.refillDays));

  // Obiettivo o premio cambiati: le tessere sui telefoni vanno ridisegnate.
  if (before.goal !== parsed.data.goal || before.reward !== parsed.data.reward) {
    const rows = await getDb().select({ id: loyaltyCards.id }).from(loyaltyCards);
    await touchCards(rows.map((row) => row.id));
  }
  return NextResponse.json({ ok: true });
}
