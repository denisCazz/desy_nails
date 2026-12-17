import type { Metadata } from "next";
import { Bell, CalendarHeart, Gift } from "lucide-react";
import { LoyaltySignupForm } from "@/components/loyalty-signup-form";
import { SectionHeading } from "@/components/section-heading";
import { issueFormToken, turnstileSiteKey } from "@/lib/anti-spam";
import { getLoyaltySettings } from "@/lib/loyalty";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata(
  "/tessera",
  "Tessera fedeltà",
  "La tessera fedeltà Desy Nails su Apple Wallet: un timbro a ogni appuntamento e un premio per te.",
);
export const dynamic = "force-dynamic";

export default async function TesseraPage() {
  const { goal, reward } = await getLoyaltySettings();
  const perks = [
    { icon: Gift, title: `${goal} timbri, un premio`, text: `Ogni appuntamento completato vale un timbro. Al ${goal}° ricevi ${reward}.` },
    { icon: CalendarHeart, title: "Promemoria", text: "Il giorno prima la tessera ti ricorda l'appuntamento." },
    { icon: Bell, title: "Novità", text: "Ogni tanto una notifica con novità e momenti giusti per il refill." },
  ];

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:py-16">
      <SectionHeading
        script="Coccole che tornano"
        title="Tessera fedeltà"
        subtitle="La tua tessera Desy Nails sempre con te, nel Wallet del tuo iPhone."
      />
      <ul className="mt-8 grid gap-4 sm:grid-cols-3">
        {perks.map((perk) => (
          <li key={perk.title} className="rounded-2xl bg-blush/30 p-4 text-sm dark:bg-blush/20">
            <perk.icon className="size-6 text-gold" />
            <p className="mt-2 font-medium text-ink">{perk.title}</p>
            <p className="text-muted">{perk.text}</p>
          </li>
        ))}
      </ul>
      <div className="mt-8">
        <LoyaltySignupForm formToken={issueFormToken()} captchaSiteKey={turnstileSiteKey()} />
      </div>
    </div>
  );
}
