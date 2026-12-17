import { NextResponse } from "next/server";
import { z } from "zod";
import {
  containsLinks,
  getClientIp,
  hashIp,
  isDisposableEmail,
  rateLimit,
  verifyFormToken,
  verifyTurnstile,
} from "@/lib/anti-spam";
import { getDb } from "@/lib/db";
import { loyaltyCards } from "@/lib/db/schema";
import { sendLoyaltyCardEmail } from "@/lib/email";
import { slugId } from "@/lib/format";
import { findCardForContact, newAuthToken } from "@/lib/loyalty";
import { normalizePhone, personNameSchema, phoneSchema } from "@/lib/validation";
import { appUrl, getWalletConfig } from "@/lib/wallet/config";

const schema = z.object({
  firstName: personNameSchema,
  lastName: personNameSchema,
  email: z.string().trim().toLowerCase().max(255).pipe(z.email()),
  phone: phoneSchema,
  website: z.string().optional().default(""),
  formToken: z.string().max(200),
  captchaToken: z.string().max(4000).optional().default(""),
});

function downloadUrl(id: string, token: string) {
  return `${appUrl()}/api/tessera/${id}?t=${encodeURIComponent(token)}`;
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!rateLimit(`loyalty:${ip}`, 5, 10 * 60 * 1000)) {
    return NextResponse.json({ error: "Troppi tentativi. Riprova tra qualche minuto." }, { status: 429 });
  }
  if (!getWalletConfig().configured) {
    return NextResponse.json(
      { error: "La tessera fedeltà non è ancora attiva. Riprova tra qualche giorno!" },
      { status: 503 },
    );
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Controlla i dati: nome, cognome, email e telefono sono obbligatori." },
      { status: 400 },
    );
  }
  const data = parsed.data;

  if (data.website.trim() !== "") {
    return NextResponse.json({ ok: true, emailed: true });
  }
  const token = verifyFormToken(data.formToken);
  if (!token.ok) {
    return NextResponse.json(
      { error: token.reason === "expired" ? "Pagina scaduta: ricaricala e riprova." : "Verifica non riuscita. Ricarica la pagina e riprova." },
      { status: 400 },
    );
  }
  const captcha = await verifyTurnstile(data.captchaToken, ip, "loyalty");
  if (!captcha.ok) {
    return NextResponse.json({ error: "Verifica anti-bot non superata. Ricarica la pagina e riprova." }, { status: 400 });
  }
  if (containsLinks(data.firstName, data.lastName)) {
    return NextResponse.json({ error: "Link e codice HTML non sono ammessi." }, { status: 400 });
  }
  if (isDisposableEmail(data.email)) {
    return NextResponse.json({ error: "Usa un indirizzo email personale, non temporaneo." }, { status: 400 });
  }

  const phone = normalizePhone(data.phone);
  const existing = await findCardForContact(data.email, phone);
  if (existing) {
    // Non diamo la tessera di qualcun altro a chi conosce solo email o telefono:
    // il link arriva all'email registrata.
    await sendLoyaltyCardEmail({
      id: existing.id,
      firstName: existing.firstName,
      email: existing.email,
      downloadUrl: downloadUrl(existing.id, existing.authToken),
      existing: true,
    });
    return NextResponse.json({ ok: true, emailed: true });
  }

  const id = slugId();
  const authToken = newAuthToken();
  await getDb().insert(loyaltyCards).values({
    id,
    firstName: data.firstName,
    lastName: data.lastName,
    email: data.email,
    phone,
    authToken,
    ipHash: hashIp(ip),
  });

  const url = downloadUrl(id, authToken);
  sendLoyaltyCardEmail({ id, firstName: data.firstName, email: data.email, downloadUrl: url, existing: false }).catch(
    (error) => console.error("[email] tessera", error),
  );
  return NextResponse.json({ ok: true, downloadUrl: url });
}
