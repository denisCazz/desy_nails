/**
 * Configurazione Apple Wallet letta dalle variabili d'ambiente.
 * I certificati possono essere passati come PEM (anche con "\n" letterali)
 * oppure come PEM codificato in base64, comodo per Coolify.
 */

function readPem(value: string | undefined) {
  const raw = value?.trim();
  if (!raw) return "";
  if (raw.includes("-----BEGIN")) return raw.replace(/\\n/g, "\n");
  return Buffer.from(raw, "base64").toString("utf8");
}

export function appUrl() {
  return (process.env.APP_URL || "https://desynails.it").replace(/\/$/, "");
}

export function getWalletConfig() {
  const passTypeId = process.env.APPLE_PASS_TYPE_ID?.trim() ?? "";
  const teamId = process.env.APPLE_TEAM_ID?.trim() ?? "";
  const signerCert = readPem(process.env.APPLE_PASS_CERT);
  const signerKey = readPem(process.env.APPLE_PASS_KEY);
  const wwdr = readPem(process.env.APPLE_WWDR_CERT);
  const signerKeyPassphrase = process.env.APPLE_PASS_KEY_PASSPHRASE || undefined;

  const latitude = Number(process.env.STUDIO_LATITUDE);
  const longitude = Number(process.env.STUDIO_LONGITUDE);
  const location =
    process.env.STUDIO_LATITUDE && process.env.STUDIO_LONGITUDE &&
    Number.isFinite(latitude) && Number.isFinite(longitude)
      ? { latitude, longitude }
      : null;

  const base = appUrl();
  return {
    passTypeId,
    teamId,
    certificates: { wwdr, signerCert, signerKey, signerKeyPassphrase },
    // Apple accetta il web service solo in HTTPS: in locale le tessere non si aggiornano.
    webServiceURL: base.startsWith("https://") ? `${base}/api/wallet` : null,
    location,
    configured: Boolean(passTypeId && teamId && signerCert && signerKey && wwdr),
  };
}

export type WalletConfig = ReturnType<typeof getWalletConfig>;
