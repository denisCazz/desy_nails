import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, gt, inArray, isNotNull, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  bookings,
  loyaltyCards,
  loyaltyStamps,
  walletRegistrations,
  type Booking,
  type LoyaltyCard,
} from "@/lib/db/schema";
import { slugId } from "@/lib/format";
import { getAllSettings, setSetting } from "@/lib/settings";
import { addMinutes, formatRomeDate, toRomeParts } from "@/lib/time";
import { isDeadToken, pushPassUpdates } from "@/lib/wallet/apns";
import { getWalletConfig } from "@/lib/wallet/config";
import { buildPass } from "@/lib/wallet/pass";

export const DEFAULT_GOAL = 10;
export const DEFAULT_REWARD = "un servizio omaggio";
export const DEFAULT_REFILL_DAYS = 21;
/** Il promemoria parte quando mancano al massimo queste ore all'appuntamento. */
const REMINDER_LEAD_HOURS = 30;
/** Le notifiche nuove partono solo in questa fascia oraria (ora di Roma). */
const QUIET_START_HOUR = 9;
const QUIET_END_HOUR = 20;

export async function getLoyaltySettings() {
  const all = await getAllSettings();
  const goal = Number(all.loyalty_goal);
  const refillDays = Number(all.loyalty_refill_days);
  return {
    goal: Number.isInteger(goal) && goal >= 2 && goal <= 20 ? goal : DEFAULT_GOAL,
    reward: all.loyalty_reward?.trim() || DEFAULT_REWARD,
    refillDays: Number.isInteger(refillDays) && refillDays >= 0 ? refillDays : DEFAULT_REFILL_DAYS,
    news: all.wallet_message ?? "",
    newsSentAt: all.wallet_message_at ? new Date(all.wallet_message_at) : null,
    instagram: all.instagram ?? "__desy.nails__",
  };
}

export function newAuthToken() {
  return randomBytes(24).toString("base64url");
}

function contactMatch(email: string, phone: string) {
  const conditions = [];
  if (email) conditions.push(eq(bookings.email, email));
  if (phone) conditions.push(eq(bookings.phone, phone));
  return conditions.length === 1 ? conditions[0] : or(...conditions);
}

export async function findCardForContact(email: string, phone: string) {
  const db = getDb();
  if (email) {
    const [byEmail] = await db.select().from(loyaltyCards).where(eq(loyaltyCards.email, email));
    if (byEmail) return byEmail;
  }
  if (phone) {
    const [byPhone] = await db.select().from(loyaltyCards).where(eq(loyaltyCards.phone, phone));
    if (byPhone) return byPhone;
  }
  return null;
}

export async function getNextBooking(card: Pick<LoyaltyCard, "email" | "phone">, now = new Date()) {
  const [next] = await getDb()
    .select()
    .from(bookings)
    .where(
      and(
        contactMatch(card.email, card.phone),
        inArray(bookings.status, ["pending", "confirmed"]),
        gt(bookings.endAt, now),
      ),
    )
    .orderBy(asc(bookings.startAt))
    .limit(1);
  return next ?? null;
}

async function getLastCompletedBooking(card: LoyaltyCard, now: Date) {
  const [last] = await getDb()
    .select()
    .from(bookings)
    .where(
      and(contactMatch(card.email, card.phone), eq(bookings.status, "completed"), lte(bookings.endAt, now)),
    )
    .orderBy(desc(bookings.endAt))
    .limit(1);
  return last ?? null;
}

export async function renderCardPass(card: LoyaltyCard) {
  const loyalty = await getLoyaltySettings();
  const next = await getNextBooking(card);
  return buildPass({
    card,
    goal: loyalty.goal,
    reward: loyalty.reward,
    news: loyalty.news,
    instagram: loyalty.instagram,
    nextBooking: next,
  });
}

/**
 * Segna le tessere come modificate e avvisa i telefoni registrati.
 * Il telefono riscarica il pass e mostra le notifiche dei campi cambiati.
 */
export async function touchCards(cardIds: string[]) {
  const ids = [...new Set(cardIds)].filter(Boolean);
  if (ids.length === 0) return { pushed: 0 };
  const db = getDb();
  await db.update(loyaltyCards).set({ updatedAt: new Date() }).where(inArray(loyaltyCards.id, ids));

  if (!getWalletConfig().configured) return { pushed: 0 };
  const registrations = await db
    .select()
    .from(walletRegistrations)
    .where(inArray(walletRegistrations.serial, ids));
  const results = await pushPassUpdates(registrations.map((row) => row.pushToken)).catch((error) => {
    console.error("[wallet] push fallito", error);
    return [];
  });
  const dead = results.filter(isDeadToken).map((result) => result.token);
  if (dead.length > 0) {
    await db.delete(walletRegistrations).where(inArray(walletRegistrations.pushToken, dead));
  }
  const failed = results.filter((result) => !result.ok && !isDeadToken(result));
  if (failed.length > 0) console.warn("[wallet] push non consegnati", failed);
  return { pushed: results.filter((result) => result.ok).length };
}

/** Da chiamare quando cambia un appuntamento: aggiorna la tessera della cliente. */
export async function refreshCardForBooking(booking: Pick<Booking, "email" | "phone">) {
  if (!process.env.DATABASE_URL) return;
  const card = await findCardForContact(booking.email, booking.phone);
  if (!card) return;
  const update: Partial<typeof loyaltyCards.$inferInsert> = {};
  // Con un nuovo appuntamento in agenda l'invito al refill non serve più.
  if (card.nudgeText && (await getNextBooking(card))) update.nudgeText = "";
  if (Object.keys(update).length > 0) {
    await getDb().update(loyaltyCards).set(update).where(eq(loyaltyCards.id, card.id));
  }
  await touchCards([card.id]);
}

export async function adjustStamps(
  cardId: string,
  delta: number,
  reason: "booking" | "manual" | "redeem",
  bookingId: string | null = null,
) {
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.insert(loyaltyStamps).values({ id: slugId(), cardId, delta, reason, bookingId });
    await tx
      .update(loyaltyCards)
      .set({
        stamps: sql`GREATEST(0, ${loyaltyCards.stamps} + ${delta})`,
        ...(reason === "redeem" ? { rewardsRedeemed: sql`${loyaltyCards.rewardsRedeemed} + 1` } : {}),
      })
      .where(eq(loyaltyCards.id, cardId));
  });
  await touchCards([cardId]);
}

/** Appuntamento completato: un timbro, una sola volta per appuntamento. */
export async function awardBookingStamp(booking: Booking) {
  const card = await findCardForContact(booking.email, booking.phone);
  if (!card) return false;
  const [existing] = await getDb()
    .select({ id: loyaltyStamps.id })
    .from(loyaltyStamps)
    .where(eq(loyaltyStamps.bookingId, booking.id));
  if (existing) return false;
  await adjustStamps(card.id, 1, "booking", booking.id);
  return true;
}

/** Appuntamento non più completato (es. stato cambiato per errore): toglie il timbro. */
export async function revokeBookingStamp(bookingId: string) {
  const db = getDb();
  const [stamp] = await db.select().from(loyaltyStamps).where(eq(loyaltyStamps.bookingId, bookingId));
  if (!stamp) return false;
  await db.transaction(async (tx) => {
    await tx.delete(loyaltyStamps).where(eq(loyaltyStamps.id, stamp.id));
    await tx
      .update(loyaltyCards)
      .set({ stamps: sql`GREATEST(0, ${loyaltyCards.stamps} - ${stamp.delta})` })
      .where(eq(loyaltyCards.id, stamp.cardId));
  });
  await touchCards([stamp.cardId]);
  return true;
}

export async function redeemReward(cardId: string) {
  const { goal } = await getLoyaltySettings();
  const [card] = await getDb().select().from(loyaltyCards).where(eq(loyaltyCards.id, cardId));
  if (!card || card.stamps < goal) return false;
  await adjustStamps(cardId, -goal, "redeem");
  return true;
}

/** Messaggio a tutte le tessere: arriva come notifica sul telefono. */
export async function broadcastMessage(message: string) {
  await setSetting("wallet_message", message);
  await setSetting("wallet_message_at", new Date().toISOString());
  const rows = await getDb().select({ id: loyaltyCards.id }).from(loyaltyCards);
  return touchCards(rows.map((row) => row.id));
}

function dayLabel(date: Date, now: Date) {
  const target = toRomeParts(date).date;
  if (target === toRomeParts(now).date) return "Oggi";
  if (target === toRomeParts(addMinutes(now, 24 * 60)).date) return "Domani";
  return formatRomeDate(date, { weekday: "long", day: "numeric", month: "long" });
}

export function reminderText(booking: Pick<Booking, "startAt" | "serviceName">, now = new Date()) {
  const time = toRomeParts(booking.startAt).time;
  return `${dayLabel(booking.startAt, now)} alle ${time} · ${booking.serviceName}. Ti aspetto! 💅`;
}

function isDaytime(now: Date) {
  const hour = Number(toRomeParts(now).hour);
  return hour >= QUIET_START_HOUR && hour < QUIET_END_HOUR;
}

/**
 * Lavoro periodico delle tessere:
 * 1. toglie promemoria di appuntamenti passati o annullati;
 * 2. manda il promemoria il giorno prima dell'appuntamento confermato;
 * 3. manda l'invito al refill qualche settimana dopo l'ultima visita.
 * Le notifiche nuove partono solo di giorno.
 */
export async function runLoyaltyScheduler(now = new Date()) {
  const db = getDb();
  const loyalty = await getLoyaltySettings();
  const touched = new Set<string>();
  let reminders = 0;
  let nudges = 0;

  // 1. Promemoria scaduti
  const withReminder = await db
    .select()
    .from(loyaltyCards)
    .where(isNotNull(loyaltyCards.reminderBookingId));
  for (const card of withReminder) {
    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, card.reminderBookingId!));
    const stillValid = booking && booking.status === "confirmed" && booking.endAt > now;
    if (!stillValid) {
      await db
        .update(loyaltyCards)
        .set({ reminderText: "", reminderBookingId: null })
        .where(eq(loyaltyCards.id, card.id));
      touched.add(card.id);
    }
  }

  if (isDaytime(now)) {
    // 2. Promemoria appuntamento
    const upcoming = await db
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.status, "confirmed"),
          gt(bookings.startAt, now),
          lte(bookings.startAt, addMinutes(now, REMINDER_LEAD_HOURS * 60)),
        ),
      )
      .orderBy(asc(bookings.startAt));
    for (const booking of upcoming) {
      const card = await findCardForContact(booking.email, booking.phone);
      if (!card || card.reminderBookingId === booking.id) continue;
      await db
        .update(loyaltyCards)
        .set({ reminderText: reminderText(booking, now), reminderBookingId: booking.id })
        .where(eq(loyaltyCards.id, card.id));
      touched.add(card.id);
      reminders += 1;
    }

    // 3. Invito al refill
    if (loyalty.refillDays > 0) {
      const due = addMinutes(now, -loyalty.refillDays * 24 * 60);
      // Visite troppo vecchie (es. all'attivazione della tessera) non generano inviti.
      const tooOld = addMinutes(due, -14 * 24 * 60);
      const cards = await db.select().from(loyaltyCards);
      for (const card of cards) {
        const last = await getLastCompletedBooking(card, now);
        if (!last || last.endAt > due || last.endAt < tooOld) continue;
        if (card.nudgeBookingId === last.id) continue;
        if (await getNextBooking(card, now)) continue;
        const weeks = Math.round((now.getTime() - last.endAt.getTime()) / (7 * 24 * 60 * 60 * 1000));
        await db
          .update(loyaltyCards)
          .set({
            nudgeText: `${card.firstName}, sono passate ${weeks} settimane dal tuo ultimo appuntamento: è il momento giusto per il refill! Prenota su desynails.it/prenota 💅`,
            nudgeBookingId: last.id,
          })
          .where(eq(loyaltyCards.id, card.id));
        touched.add(card.id);
        nudges += 1;
      }
    }
  }

  if (touched.size > 0) await touchCards([...touched]);
  return { reminders, nudges, updated: touched.size };
}
