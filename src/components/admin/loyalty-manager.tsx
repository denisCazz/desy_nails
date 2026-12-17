"use client";

import { Gift, Minus, Plus, Search, Send, Smartphone, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LoyaltyCard } from "@/lib/db/schema";
import { formatRomeDate } from "@/lib/time";

type CardRow = LoyaltyCard & { devices: number };
type Settings = {
  goal: number;
  reward: string;
  refillDays: number;
  news: string;
  newsSentAt: string | null;
};

const inputClass =
  "w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/30";

export function LoyaltyManager({
  cards,
  settings,
  highlight,
}: {
  cards: CardRow[];
  settings: Settings;
  highlight: string;
}) {
  const [rows, setRows] = useState(cards);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const highlighted = useRef<HTMLElement | null>(null);

  useEffect(() => {
    highlighted.current?.scrollIntoView({ block: "center" });
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      `${row.firstName} ${row.lastName} ${row.email} ${row.phone}`.toLowerCase().includes(q),
    );
  }, [rows, query]);

  async function act(id: string, action: "stamp" | "unstamp" | "redeem") {
    setBusy(id);
    setNotice("");
    const res = await fetch(`/api/admin/loyalty/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = (await res.json().catch(() => ({}))) as { card?: LoyaltyCard; error?: string };
    setBusy(null);
    if (!res.ok || !data.card) {
      setNotice(data.error ?? "Operazione non riuscita");
      return;
    }
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...data.card } : row)));
  }

  async function remove(row: CardRow) {
    if (!confirm(`Eliminare la tessera di ${row.firstName} ${row.lastName}? I timbri andranno persi.`)) return;
    const res = await fetch(`/api/admin/loyalty/${row.id}`, { method: "DELETE" });
    if (res.ok) setRows((current) => current.filter((item) => item.id !== row.id));
  }

  const ready = rows.filter((row) => row.stamps >= settings.goal).length;

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Tessere" value={rows.length} />
        <Stat label="Sul telefono" value={rows.filter((row) => row.devices > 0).length} />
        <Stat label="Premi da dare" value={ready} />
      </div>

      <BroadcastForm settings={settings} />
      <SettingsForm settings={settings} />

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-serif text-2xl text-mauve">Clienti</h3>
          <label className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-2.5 size-4 text-muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cerca nome, email, telefono"
              className={`${inputClass} pl-9`}
            />
          </label>
        </div>
        {notice ? <p className="mb-3 text-sm text-rose">{notice}</p> : null}
        {filtered.length === 0 ? (
          <p className="text-muted">Nessuna tessera{query ? " trovata" : " per ora"}.</p>
        ) : (
          <ul className="space-y-3">
            {filtered.map((row) => {
              const isHighlight = row.id === highlight;
              return (
                <li
                  key={row.id}
                  ref={isHighlight ? (node) => { highlighted.current = node; } : undefined}
                  className={`gold-border rounded-2xl bg-surface p-4 ${isHighlight ? "ring-2 ring-gold" : ""}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-serif text-lg text-mauve">
                        {row.firstName} {row.lastName}
                      </p>
                      <p className="text-sm text-muted">
                        {row.email} · {row.phone}
                      </p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted">
                        <Smartphone className="size-3.5" />
                        {row.devices > 0 ? "Nel Wallet" : "Non ancora aggiunta al Wallet"}
                        {row.rewardsRedeemed > 0 ? ` · ${row.rewardsRedeemed} premi ricevuti` : ""}
                      </p>
                      {row.reminderText ? (
                        <p className="mt-1 text-xs text-gold">Promemoria: {row.reminderText}</p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Togli un timbro"
                        disabled={busy === row.id || row.stamps === 0}
                        onClick={() => act(row.id, "unstamp")}
                        className="grid size-9 place-items-center rounded-full border border-line disabled:opacity-40"
                      >
                        <Minus className="size-4" />
                      </button>
                      <span className="min-w-14 text-center font-serif text-2xl text-gold tabular-nums">
                        {row.stamps}/{settings.goal}
                      </span>
                      <button
                        type="button"
                        aria-label="Aggiungi un timbro"
                        disabled={busy === row.id}
                        onClick={() => act(row.id, "stamp")}
                        className="grid size-9 place-items-center rounded-full bg-gold text-[#3a2c2e] disabled:opacity-40"
                      >
                        <Plus className="size-4" />
                      </button>
                    </div>
                  </div>
                  <StampDots stamps={row.stamps} goal={settings.goal} />
                  <div className="mt-3 flex flex-wrap gap-2">
                    {row.stamps >= settings.goal ? (
                      <button
                        type="button"
                        disabled={busy === row.id}
                        onClick={() => act(row.id, "redeem")}
                        className="inline-flex items-center gap-2 rounded-full bg-mauve px-4 py-2 text-sm text-paper disabled:opacity-40"
                      >
                        <Gift className="size-4" />
                        Premio consegnato
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => remove(row)}
                      className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-sm text-muted hover:text-rose"
                    >
                      <Trash2 className="size-4" />
                      Elimina
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="gold-border rounded-2xl bg-surface p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-serif text-3xl text-gold">{value}</p>
    </div>
  );
}

function StampDots({ stamps, goal }: { stamps: number; goal: number }) {
  return (
    <div className="mt-3 flex flex-wrap gap-1.5" aria-hidden="true">
      {Array.from({ length: goal }, (_, index) => (
        <span
          key={index}
          className={`size-4 rounded-full border ${index < stamps ? "border-mauve bg-mauve" : "border-gold"}`}
        />
      ))}
    </div>
  );
}

function BroadcastForm({ settings }: { settings: Settings }) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState("");
  const [lastSent, setLastSent] = useState(settings.newsSentAt);
  const [current, setCurrent] = useState(settings.news);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const hoursSince = lastSent ? (Date.now() - new Date(lastSent).getTime()) / 3_600_000 : Infinity;
    if (hoursSince < 72 && !confirm("Hai mandato un messaggio da poco. Troppe notifiche fanno togliere la tessera: inviare comunque?")) {
      return;
    }
    setSending(true);
    setStatus("");
    const res = await fetch("/api/admin/loyalty/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    });
    const data = (await res.json().catch(() => ({}))) as { pushed?: number; error?: string };
    setSending(false);
    if (!res.ok) {
      setStatus(data.error ?? "Invio non riuscito");
      return;
    }
    setCurrent(message);
    setMessage("");
    setLastSent(new Date().toISOString());
    setStatus(`Inviato a ${data.pushed ?? 0} telefoni.`);
  }

  return (
    <section className="gold-border rounded-2xl bg-surface p-5">
      <h3 className="font-serif text-2xl text-mauve">Notifica a tutte le clienti</h3>
      <p className="mt-1 text-sm text-muted">
        Arriva come notifica sul telefono e resta sul retro della tessera. Usala con parsimonia
        (es. posti liberi, novità, auguri).
      </p>
      {current ? (
        <p className="mt-3 rounded-xl bg-blush/30 px-3 py-2 text-sm dark:bg-blush/20">
          Ultimo messaggio{lastSent ? ` (${formatRomeDate(new Date(lastSent), { dateStyle: "medium", timeStyle: "short" })})` : ""}: {current}
        </p>
      ) : null}
      <form onSubmit={send} className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          maxLength={200}
          placeholder="Es. Sabato si è liberato un posto alle 11:00 ✨"
          className={inputClass}
        />
        <button
          type="submit"
          disabled={sending || message.trim().length < 3}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-gold px-5 py-2 text-sm font-medium text-[#3a2c2e] disabled:opacity-50"
        >
          <Send className="size-4" />
          {sending ? "Invio…" : "Invia"}
        </button>
      </form>
      {status ? <p className="mt-2 text-sm text-muted">{status}</p> : null}
    </section>
  );
}

function SettingsForm({ settings }: { settings: Settings }) {
  const [goal, setGoal] = useState(settings.goal);
  const [reward, setReward] = useState(settings.reward);
  const [refillDays, setRefillDays] = useState(settings.refillDays);
  const [status, setStatus] = useState("");

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setStatus("");
    const res = await fetch("/api/admin/loyalty/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ goal, reward, refillDays }),
    });
    setStatus(res.ok ? "Salvato." : "Valori non validi.");
  }

  return (
    <section className="gold-border rounded-2xl bg-surface p-5">
      <h3 className="font-serif text-2xl text-mauve">Regole della tessera</h3>
      <form onSubmit={save} className="mt-3 grid gap-3 sm:grid-cols-[8rem_1fr_10rem_auto] sm:items-end">
        <label className="text-sm">
          <span className="mb-1 block text-muted">Timbri per premio</span>
          <input type="number" min={2} max={20} value={goal} onChange={(e) => setGoal(Number(e.target.value))} className={inputClass} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-muted">Premio</span>
          <input value={reward} maxLength={120} onChange={(e) => setReward(e.target.value)} className={inputClass} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-muted">Invito refill dopo (giorni, 0 = mai)</span>
          <input type="number" min={0} max={120} value={refillDays} onChange={(e) => setRefillDays(Number(e.target.value))} className={inputClass} />
        </label>
        <button type="submit" className="rounded-full bg-gold px-5 py-2 text-sm font-medium text-[#3a2c2e]">
          Salva
        </button>
      </form>
      <p className="mt-2 text-xs text-muted">
        I timbri si aggiungono da soli quando segni un appuntamento come completato. Il promemoria
        parte il giorno prima per gli appuntamenti confermati (solo tra le 9 e le 20).
      </p>
      {status ? <p className="mt-2 text-sm text-muted">{status}</p> : null}
    </section>
  );
}
