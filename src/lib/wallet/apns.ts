import http2 from "node:http2";
import { getWalletConfig } from "./config";

const APNS_HOST = "https://api.push.apple.com";

export type PushResult = { token: string; ok: boolean; status: number; reason?: string };

/**
 * Avvisa i dispositivi che il pass è cambiato. Il telefono poi scarica la nuova
 * versione dal web service e mostra la notifica dei campi con `changeMessage`.
 * Il push per Wallet si firma con lo stesso certificato del pass.
 */
export async function pushPassUpdates(pushTokens: string[]): Promise<PushResult[]> {
  const tokens = [...new Set(pushTokens)].filter(Boolean);
  if (tokens.length === 0) return [];
  const config = getWalletConfig();
  if (!config.configured) return [];

  const client = http2.connect(APNS_HOST, {
    cert: config.certificates.signerCert,
    key: config.certificates.signerKey,
    passphrase: config.certificates.signerKeyPassphrase,
  });
  client.on("error", (error) => console.error("[apns] connessione", error));

  try {
    return await Promise.all(tokens.map((token) => sendOne(client, token, config.passTypeId)));
  } finally {
    client.close();
  }
}

function sendOne(client: http2.ClientHttp2Session, token: string, topic: string) {
  return new Promise<PushResult>((resolve) => {
    const request = client.request({
      ":method": "POST",
      ":path": `/3/device/${token}`,
      "apns-topic": topic,
      "content-type": "application/json",
    });
    let status = 0;
    let body = "";
    request.setEncoding("utf8");
    request.setTimeout(10_000, () => {
      request.close();
      resolve({ token, ok: false, status: 0, reason: "timeout" });
    });
    request.on("response", (headers) => {
      status = Number(headers[":status"] ?? 0);
    });
    request.on("data", (chunk: string) => {
      body += chunk;
    });
    request.on("end", () => {
      let reason: string | undefined;
      try {
        reason = body ? (JSON.parse(body) as { reason?: string }).reason : undefined;
      } catch {
        reason = body || undefined;
      }
      resolve({ token, ok: status === 200, status, reason });
    });
    request.on("error", (error) => {
      resolve({ token, ok: false, status: 0, reason: error.message });
    });
    request.end("{}");
  });
}

/** Token da eliminare: il dispositivo non ha più il pass o il token non è valido. */
export function isDeadToken(result: PushResult) {
  return (
    result.status === 410 ||
    (result.status === 400 && (result.reason === "BadDeviceToken" || result.reason === "DeviceTokenNotForTopic"))
  );
}
