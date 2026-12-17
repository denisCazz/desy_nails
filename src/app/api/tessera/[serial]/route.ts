import { timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { loyaltyCards } from "@/lib/db/schema";
import { renderCardPass } from "@/lib/loyalty";
import { pkpassResponse } from "@/lib/wallet/web-service";

/** Download del .pkpass dal link ricevuto dopo l'iscrizione o via email. */
export async function GET(request: Request, context: RouteContext<"/api/tessera/[serial]">) {
  const { serial } = await context.params;
  const token = new URL(request.url).searchParams.get("t") ?? "";
  const [card] = await getDb().select().from(loyaltyCards).where(eq(loyaltyCards.id, serial));
  const valid =
    card &&
    token.length === card.authToken.length &&
    timingSafeEqual(Buffer.from(token), Buffer.from(card.authToken));
  if (!valid) return new Response("Tessera non trovata", { status: 404 });

  try {
    return pkpassResponse(await renderCardPass(card), card.updatedAt);
  } catch (error) {
    console.error("[wallet] generazione pass fallita", error);
    return new Response("Tessera non disponibile al momento", { status: 503 });
  }
}
