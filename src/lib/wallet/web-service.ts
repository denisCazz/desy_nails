import { and, eq } from "drizzle-orm";
import { timingSafeEqual } from "node:crypto";
import { getDb } from "@/lib/db";
import { loyaltyCards } from "@/lib/db/schema";
import { getWalletConfig } from "./config";

/** Verifica l'header `Authorization: ApplePass <token>` mandato da Wallet. */
export async function authorizedCard(request: Request, passTypeId: string, serial: string) {
  const config = getWalletConfig();
  if (!config.configured || passTypeId !== config.passTypeId) return null;
  const header = request.headers.get("authorization") ?? "";
  const match = header.match(/^ApplePass\s+(.+)$/);
  if (!match) return null;
  const [card] = await getDb()
    .select()
    .from(loyaltyCards)
    .where(and(eq(loyaltyCards.id, serial)));
  if (!card) return null;
  const expected = Buffer.from(card.authToken);
  const actual = Buffer.from(match[1].trim());
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  return card;
}

export function pkpassResponse(buffer: Buffer, lastModified: Date, filename = "desy-nails.pkpass") {
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.apple.pkpass",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Last-Modified": lastModified.toUTCString(),
      "Cache-Control": "no-store",
    },
  });
}
