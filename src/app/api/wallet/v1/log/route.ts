/** Errori segnalati da Wallet sul web service (utile in fase di configurazione). */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { logs?: unknown } | null;
  if (Array.isArray(body?.logs)) {
    for (const line of body.logs.slice(0, 20)) console.warn("[wallet] log Apple:", String(line).slice(0, 500));
  }
  return new Response(null, { status: 200 });
}
