const INTERVAL_MS = 10 * 60 * 1000;

/** Avvia il lavoro periodico delle tessere Wallet (promemoria, inviti al refill). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (!process.env.DATABASE_URL || process.env.WALLET_SCHEDULER === "off") return;

  const { runLoyaltyScheduler } = await import("./lib/loyalty");
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const result = await runLoyaltyScheduler();
      if (result.updated > 0) console.log("[wallet] scheduler", result);
    } catch (error) {
      console.error("[wallet] scheduler fallito", error);
    } finally {
      running = false;
    }
  };
  setTimeout(tick, 30_000);
  setInterval(tick, INTERVAL_MS).unref();
}
