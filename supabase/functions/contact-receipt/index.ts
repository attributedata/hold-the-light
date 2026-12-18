// Emails people a copy of what they sent through the form in Hold the light.
// Called by the database with an entry's id. The id can't be guessed and each one sends once,
// so calling this address from outside does nothing.
// Needs one of these secrets:
//   MAILGUN_API_KEY  (Attribute Data's DNS is already set up for Mailgun. MAILGUN_DOMAIN is optional.)
//   RESEND_API_KEY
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

const FROM = "Attribute Data <contactus@attributedata.com>";
const REPLY = "contactus@attributedata.com";
type Mail = { subject: string; text: string; html: string };

async function mailgun(to: string, m: Mail) {
  // The account may hold the domain under either name, so the second is tried when the first is unknown to it.
  const domains = env("MAILGUN_DOMAIN") ? [env("MAILGUN_DOMAIN")] : ["mg.attributedata.com", "attributedata.com"];
  let res = new Response("no domain", { status: 599 });
  for (const domain of domains) {
    const body = new FormData();
    for (const [k, v] of Object.entries({ from: FROM, to, "h:Reply-To": REPLY, subject: m.subject, text: m.text, html: m.html, "o:tracking": "no" })) body.set(k, v);
    res = await fetch(`https://api.mailgun.net/v3/${domain}/messages`, {
      method: "POST",
      headers: { Authorization: `Basic ${btoa(`api:${env("MAILGUN_API_KEY")}`)}` },
      body,
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok || ![401, 403, 404].includes(res.status)) break;
  }
  return res;
}

const resend = (to: string, m: Mail, id: string) =>
  fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env("RESEND_API_KEY")}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `hold-the-light-${id}`,
    },
    body: JSON.stringify({ from: FROM, reply_to: REPLY, to: [to], ...m }),
    signal: AbortSignal.timeout(10000),
  });

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("", { status: 405 });
  const { id } = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/.test(id ?? "")) return new Response("", { status: 400 });

  // Checked before claiming, so entries wait in the queue until the key is there.
  if (!env("MAILGUN_API_KEY") && !env("RESEND_API_KEY")) return new Response("email is not set up yet", { status: 503 });

  const claimed = await rpc("claim_receipt", { p_id: id });
  const entry = claimed.ok ? await claimed.json() : null;
  if (!entry) return new Response("nothing to send", { status: 404 });

  const mail = message(entry) as Mail;
  const sent = await (env("MAILGUN_API_KEY") ? mailgun(entry.email, mail) : resend(entry.email, mail, id))
    .catch((e) => new Response(String(e), { status: 599 }));

  if (!sent.ok) {
    await rpc("release_receipt", { p_id: id, p_error: `${sent.status} ${await sent.text()}` });
    console.error("receipt not sent", sent.status);
    return new Response("not sent", { status: 502 });
  }
  return new Response("sent");
});
