import { count, desc, inArray } from "drizzle-orm";
import { LoyaltyManager } from "@/components/admin/loyalty-manager";
import { getDb } from "@/lib/db";
import { loyaltyCards, walletRegistrations } from "@/lib/db/schema";
import { getLoyaltySettings } from "@/lib/loyalty";
import { getWalletConfig } from "@/lib/wallet/config";

export const dynamic = "force-dynamic";

export default async function AdminLoyaltyPage({ searchParams }: PageProps<"/admin/tessere">) {
  const { c } = await searchParams;
  const db = getDb();
  const cards = await db.select().from(loyaltyCards).orderBy(desc(loyaltyCards.updatedAt));
  const devices = cards.length
    ? await db
        .select({ serial: walletRegistrations.serial, value: count() })
        .from(walletRegistrations)
        .where(inArray(walletRegistrations.serial, cards.map((card) => card.id)))
        .groupBy(walletRegistrations.serial)
    : [];
  const settings = await getLoyaltySettings();
  const config = getWalletConfig();

  return (
    <div>
      <h2 className="mb-6 font-serif text-3xl text-mauve">Tessere fedeltà</h2>
      {!config.configured ? (
        <p className="mb-6 rounded-xl bg-rose/15 px-4 py-3 text-sm text-rose-700 dark:text-rose">
          Apple Wallet non è ancora configurato: mancano certificati o identificativi Apple nelle
          variabili d&apos;ambiente (vedi WALLET.md). Le iscrizioni dal sito sono disattivate.
        </p>
      ) : !config.webServiceURL ? (
        <p className="mb-6 rounded-xl bg-rose/15 px-4 py-3 text-sm text-rose-700 dark:text-rose">
          APP_URL non è in HTTPS: le tessere si scaricano ma non si aggiornano e non ricevono notifiche.
        </p>
      ) : null}
      <LoyaltyManager
        cards={cards.map((card) => ({
          ...card,
          devices: devices.find((row) => row.serial === card.id)?.value ?? 0,
        }))}
        settings={{
          goal: settings.goal,
          reward: settings.reward,
          refillDays: settings.refillDays,
          news: settings.news,
          newsSentAt: settings.newsSentAt?.toISOString() ?? null,
        }}
        highlight={typeof c === "string" ? c : ""}
      />
    </div>
  );
}
