import { NextResponse } from "next/server";
import { z } from "zod";
import { unauthorizedIfGuest } from "@/lib/admin-api";
import { broadcastMessage } from "@/lib/loyalty";

const schema = z.object({ message: z.string().trim().min(3).max(200) });

/** Manda un messaggio a tutte le tessere: arriva come notifica sul telefono. */
export async function POST(request: Request) {
  const denied = await unauthorizedIfGuest();
  if (denied) return denied;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Scrivi un messaggio tra 3 e 200 caratteri" }, { status: 400 });
  }
  const result = await broadcastMessage(parsed.data.message);
  return NextResponse.json({ ok: true, ...result });
}
