"use client";

import { Check, Wallet } from "lucide-react";
import { useState } from "react";
import { TurnstileWidget } from "@/components/turnstile-widget";

const inputClass =
  "w-full rounded-xl border border-line bg-paper px-4 py-3 text-base placeholder:text-muted/70 focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/30";
const labelClass = "mb-1 block text-sm font-medium text-ink";

type Result = { downloadUrl?: string; emailed?: boolean };

export function LoyaltySignupForm({
  formToken,
  captchaSiteKey,
}: {
  formToken: string;
  captchaSiteKey: string;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (captchaSiteKey && !captchaToken) {
      setError("Completa la verifica anti-bot.");
      return;
    }
    setSubmitting(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const res = await fetch("/api/tessera", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: String(form.get("firstName") ?? ""),
          lastName: String(form.get("lastName") ?? ""),
          email: String(form.get("email") ?? ""),
          phone: String(form.get("phone") ?? ""),
          website: String(form.get("website") ?? ""),
          formToken,
          captchaToken: captchaToken ?? "",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Result & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Qualcosa è andato storto. Riprova.");
        setCaptchaReset((value) => value + 1);
        setCaptchaToken(null);
        return;
      }
      setResult(data);
    } catch {
      setError("Connessione non riuscita. Riprova.");
    } finally {
      setSubmitting(false);
    }
  }

  if (result?.downloadUrl) {
    return (
      <div className="gold-border space-y-4 rounded-2xl bg-surface p-6 text-center">
        <Check className="mx-auto size-10 text-gold" />
        <h3 className="font-serif text-2xl text-mauve">La tua tessera è pronta</h3>
        <p className="text-muted">
          Tocca il pulsante dal tuo iPhone per aggiungerla a Apple Wallet. Ti ho mandato il link
          anche via email.
        </p>
        <a
          href={result.downloadUrl}
          className="inline-flex h-13 items-center gap-2 rounded-xl bg-black px-6 text-base font-medium text-white"
        >
          <Wallet className="size-5" />
          Aggiungi a Apple Wallet
        </a>
      </div>
    );
  }

  if (result?.emailed) {
    return (
      <div className="gold-border space-y-3 rounded-2xl bg-surface p-6 text-center">
        <Check className="mx-auto size-10 text-gold" />
        <h3 className="font-serif text-2xl text-mauve">Controlla la tua email</h3>
        <p className="text-muted">
          Esiste già una tessera con questi dati: ti ho inviato il link per aggiungerla al Wallet
          all&apos;indirizzo email registrato.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="gold-border space-y-4 rounded-2xl bg-surface p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className={labelClass}>Nome</span>
          <input required name="firstName" autoComplete="given-name" maxLength={60} className={inputClass} />
        </label>
        <label>
          <span className={labelClass}>Cognome</span>
          <input required name="lastName" autoComplete="family-name" maxLength={60} className={inputClass} />
        </label>
      </div>
      <label className="block">
        <span className={labelClass}>Email</span>
        <input required type="email" name="email" autoComplete="email" maxLength={255} className={inputClass} />
      </label>
      <label className="block">
        <span className={labelClass}>Telefono</span>
        <input required type="tel" name="phone" autoComplete="tel" maxLength={32} className={inputClass} />
        <span className="mt-1 block text-xs text-muted">
          Usa gli stessi dati delle prenotazioni: così i timbri arrivano da soli.
        </span>
      </label>
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Sito web
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <label className="flex items-start gap-3 text-sm text-muted">
        <input required type="checkbox" name="privacy" className="mt-0.5 size-5 shrink-0 accent-gold" />
        <span>
          Acconsento al trattamento dei miei dati per la tessera fedeltà e a ricevere sul Wallet
          promemoria degli appuntamenti e qualche novità dallo studio.
        </span>
      </label>
      {captchaSiteKey ? (
        <TurnstileWidget
          siteKey={captchaSiteKey}
          action="loyalty"
          resetKey={captchaReset}
          onTokenChange={setCaptchaToken}
        />
      ) : null}
      {error ? (
        <p role="alert" className="rounded-xl bg-rose/15 px-4 py-3 text-sm text-rose-700 dark:text-rose">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={submitting}
        className="h-13 w-full rounded-full bg-gold text-base font-medium text-[#3a2c2e] transition disabled:opacity-50"
      >
        {submitting ? "Creo la tessera…" : "Crea la mia tessera"}
      </button>
    </form>
  );
}
