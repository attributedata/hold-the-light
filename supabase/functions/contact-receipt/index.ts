// Emails people a copy of what they sent through the form in Hold the light.
// Called by the database with an entry's id. The id can't be guessed and each one sends once,
// so calling this address from outside does nothing.
// Secret needed: RESEND_API_KEY
import { message } from "./message.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const rpc = (fn: string, body: unknown) =>
  fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: env("SUPABASE_SERVICE_ROLE_KEY"),
      Authorization: `Bearer ${env("SUPABASE_SERVICE_ROLE_KEY")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("", { status: 405 });
  const { id } = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/.test(id ?? "")) return new Response("", { status: 400 });

  // Checked before claiming, so entries wait in the queue until the key is there.
  if (!env("RESEND_API_KEY")) return new Response("email is not set up yet", { status: 503 });

  const claimed = await rpc("claim_receipt", { p_id: id });
  const entry = claimed.ok ? await claimed.json() : null;
  if (!entry) return new Response("nothing to send", { status: 404 });

  const sent = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env("RESEND_API_KEY")}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `hold-the-light-${id}`,
    },
    body: JSON.stringify({
      from: "Attribute Data <contactus@attributedata.com>",
      reply_to: "contactus@attributedata.com",
      to: [entry.email],
      ...message(entry),
    }),
    signal: AbortSignal.timeout(10000),
  }).catch((e) => new Response(String(e), { status: 599 }));

  if (!sent.ok) {
    await rpc("release_receipt", { p_id: id, p_error: `${sent.status} ${await sent.text()}` });
    console.error("receipt not sent", sent.status);
    return new Response("not sent", { status: 502 });
  }
  return new Response("sent");
});
