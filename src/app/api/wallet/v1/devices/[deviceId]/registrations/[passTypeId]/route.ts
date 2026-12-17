import { and, eq, gt } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { loyaltyCards, walletRegistrations } from "@/lib/db/schema";
import { getWalletConfig } from "@/lib/wallet/config";

/** Elenco dei pass di questo dispositivo cambiati dopo `passesUpdatedSince`. */
export async function GET(
  request: Request,
  context: RouteContext<"/api/wallet/v1/devices/[deviceId]/registrations/[passTypeId]">,
) {
  const { deviceId, passTypeId } = await context.params;
  if (passTypeId !== getWalletConfig().passTypeId) return new Response(null, { status: 404 });

  const since = new URL(request.url).searchParams.get("passesUpdatedSince");
  const sinceDate = since ? new Date(since) : null;
  const conditions = [eq(walletRegistrations.deviceLibraryId, deviceId)];
  if (sinceDate && !Number.isNaN(sinceDate.getTime())) {
    conditions.push(gt(loyaltyCards.updatedAt, sinceDate));
  }

  const rows = await getDb()
    .select({ serial: loyaltyCards.id, updatedAt: loyaltyCards.updatedAt })
    .from(walletRegistrations)
    .innerJoin(loyaltyCards, eq(loyaltyCards.id, walletRegistrations.serial))
    .where(and(...conditions));
  if (rows.length === 0) return new Response(null, { status: 204 });

  const latest = rows.reduce((max, row) => (row.updatedAt > max ? row.updatedAt : max), rows[0].updatedAt);
  return Response.json({
    serialNumbers: rows.map((row) => row.serial),
    lastUpdated: latest.toISOString(),
  });
}
