import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { walletRegistrations } from "@/lib/db/schema";
import { authorizedCard } from "@/lib/wallet/web-service";

type Context = RouteContext<"/api/wallet/v1/devices/[deviceId]/registrations/[passTypeId]/[serial]">;

const bodySchema = z.object({ pushToken: z.string().min(1).max(255) });

/** Wallet registra il dispositivo per ricevere gli aggiornamenti del pass. */
export async function POST(request: Request, context: Context) {
  const { deviceId, passTypeId, serial } = await context.params;
  if (!(await authorizedCard(request, passTypeId, serial))) {
    return new Response(null, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || deviceId.length > 128) return new Response(null, { status: 400 });

  const db = getDb();
  const [existing] = await db
    .select()
    .from(walletRegistrations)
    .where(and(eq(walletRegistrations.deviceLibraryId, deviceId), eq(walletRegistrations.serial, serial)));
  if (existing) {
    if (existing.pushToken !== parsed.data.pushToken) {
      await db
        .update(walletRegistrations)
        .set({ pushToken: parsed.data.pushToken })
        .where(and(eq(walletRegistrations.deviceLibraryId, deviceId), eq(walletRegistrations.serial, serial)));
    }
    return new Response(null, { status: 200 });
  }
  await db.insert(walletRegistrations).values({
    deviceLibraryId: deviceId,
    serial,
    pushToken: parsed.data.pushToken,
  });
  return new Response(null, { status: 201 });
}

/** Il pass è stato rimosso dal telefono. */
export async function DELETE(request: Request, context: Context) {
  const { deviceId, passTypeId, serial } = await context.params;
  if (!(await authorizedCard(request, passTypeId, serial))) {
    return new Response(null, { status: 401 });
  }
  await getDb()
    .delete(walletRegistrations)
    .where(and(eq(walletRegistrations.deviceLibraryId, deviceId), eq(walletRegistrations.serial, serial)));
  return new Response(null, { status: 200 });
}
