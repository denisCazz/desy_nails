import { PKPass } from "passkit-generator";
import type { LoyaltyCard } from "@/lib/db/schema";
import { formatRomeDate } from "@/lib/time";
import { appUrl, getWalletConfig } from "./config";
import { renderPassImages } from "./images";

export type PassContext = {
  card: LoyaltyCard;
  goal: number;
  reward: string;
  /** Prossimo appuntamento attivo della cliente (in attesa o confermato). */
  nextBooking: { startAt: Date; endAt: Date; serviceName: string; status: string } | null;
  /** Messaggio inviato dall'admin a tutte le tessere. */
  news: string;
  instagram: string;
};

const COLORS = {
  backgroundColor: "rgb(251, 243, 240)",
  foregroundColor: "rgb(58, 44, 46)",
  labelColor: "rgb(143, 78, 86)",
};

export function formatAppointment(date: Date) {
  return formatRomeDate(date, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function stampsLabel(stamps: number, goal: number) {
  return stamps >= goal ? "Premio pronto 🎁" : `${stamps}/${goal}`;
}

/** Costruisce il file .pkpass firmato per una tessera. */
export async function buildPass(ctx: PassContext) {
  const config = getWalletConfig();
  if (!config.configured) {
    throw new Error("Apple Wallet non configurato: mancano certificati o identificativi");
  }
  const { card, goal, reward, nextBooking, news } = ctx;
  const base = appUrl();

  const passJson = {
    formatVersion: 1,
    passTypeIdentifier: config.passTypeId,
    teamIdentifier: config.teamId,
    serialNumber: card.id,
    organizationName: "Desy Nails",
    description: "Tessera fedeltà Desy Nails",
    ...COLORS,
    ...(config.webServiceURL
      ? { webServiceURL: config.webServiceURL, authenticationToken: card.authToken }
      : {}),
    storeCard: {},
  };

  const images = await renderPassImages(card.stamps, goal);
  const pass = new PKPass(
    { ...images, "pass.json": Buffer.from(JSON.stringify(passJson)) },
    config.certificates,
  );

  pass.headerFields.push({
    key: "stamps",
    label: "TIMBRI",
    value: stampsLabel(card.stamps, goal),
    changeMessage: "Timbri: %@ ✨",
  });

  pass.secondaryFields.push({
    key: "name",
    label: "CLIENTE",
    value: `${card.firstName} ${card.lastName}`.trim(),
  });
  if (nextBooking) {
    const pending = nextBooking.status === "pending";
    pass.secondaryFields.push({
      key: "next",
      label: pending ? "APPUNTAMENTO (DA CONFERMARE)" : "PROSSIMO APPUNTAMENTO",
      value: formatAppointment(nextBooking.startAt),
      changeMessage: pending ? "Richiesta ricevuta: %@" : "Appuntamento confermato: %@",
      textAlignment: "PKTextAlignmentRight",
    });
  }

  if (card.reminderText) {
    pass.auxiliaryFields.push({
      key: "reminder",
      label: "PROMEMORIA",
      value: card.reminderText,
      changeMessage: "%@",
    });
  } else {
    pass.auxiliaryFields.push({
      key: "reward",
      label: "PREMIO",
      value: `Al ${goal}° timbro: ${reward}`,
    });
  }

  if (card.nudgeText) {
    pass.backFields.push({ key: "nudge", label: "Per te", value: card.nudgeText, changeMessage: "%@" });
  }
  if (news) {
    pass.backFields.push({ key: "news", label: "Novità", value: news, changeMessage: "%@" });
  }
  if (nextBooking) {
    pass.backFields.push({
      key: "next-detail",
      label: "Prossimo appuntamento",
      value: `${formatAppointment(nextBooking.startAt)} · ${nextBooking.serviceName}`,
    });
  }
  pass.backFields.push(
    {
      key: "how",
      label: "Come funziona",
      value: `Ogni appuntamento completato vale un timbro. Al ${goal}° timbro ricevi ${reward}.`,
    },
    {
      key: "rewards",
      label: "Premi già ricevuti",
      value: String(card.rewardsRedeemed),
    },
    {
      key: "book",
      label: "Prenota",
      value: `${base}/prenota`,
      attributedValue: `<a href="${base}/prenota">Prenota il prossimo appuntamento</a>`,
    },
    {
      key: "instagram",
      label: "Instagram",
      value: `https://www.instagram.com/${ctx.instagram}/`,
    },
    { key: "serial", label: "Numero tessera", value: card.id.slice(0, 8).toUpperCase() },
  );

  pass.setBarcodes({
    format: "PKBarcodeFormatQR",
    message: `${base}/admin/tessere?c=${card.id}`,
    messageEncoding: "iso-8859-1",
    altText: card.id.slice(0, 8).toUpperCase(),
  });

  if (nextBooking) {
    const showFrom = new Date(nextBooking.startAt.getTime() - 3 * 60 * 60 * 1000);
    pass.setRelevantDates([{ startDate: showFrom, endDate: nextBooking.endAt }]);
    pass.setRelevantDate(showFrom);
  }
  if (config.location) {
    pass.setLocations({ ...config.location, relevantText: "Sei vicina allo studio ✨" });
  }

  return pass.getAsBuffer();
}
