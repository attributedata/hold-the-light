// For each entry in the Hold the light form: emails the person a copy of what they sent, and tells the team.
// Called by the database with an entry's id. The id can't be guessed and each one sends once,
// so calling this address from outside does nothing.
// Needs one of these secrets:
//   MAILGUN_API_KEY  (Attribute Data's DNS is already set up for Mailgun. MAILGUN_DOMAIN is optional.)
//   RESEND_API_KEY
import { alert, message } from "./message.ts";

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
// Who hears about new entries: private.recipients in the database.
const team = async () => {
  const r = await rpc("team_for", { p_kind: "enquiry" });
  const to = r.ok ? await r.json() : [];
  return to.length ? to as string[] : [REPLY];
};
type Mail = { subject: string; text: string; html: string };

async function mailgun(to: string[], m: Mail, reply: string) {
  // The account may hold the domain under either name, so the second is tried when the first is unknown to it.
  const domains = env("MAILGUN_DOMAIN") ? [env("MAILGUN_DOMAIN")] : ["mg.attributedata.com", "attributedata.com"];
  let res = new Response("no domain", { status: 599 });
  for (const domain of domains) {
    const body = new FormData();
    for (const [k, v] of Object.entries({ from: FROM, to: to.join(", "), "h:Reply-To": reply, subject: m.subject, text: m.text, html: m.html, "o:tracking": "no" })) body.set(k, v);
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

const resend = (to: string[], m: Mail, reply: string, key: string) =>
  fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env("RESEND_API_KEY")}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `hold-the-light-${key}`,
    },
    body: JSON.stringify({ from: FROM, reply_to: reply, to, ...m }),
    signal: AbortSignal.timeout(10000),
  });

const send = (to: string[], m: Mail, reply: string, key: string) =>
  (env("MAILGUN_API_KEY") ? mailgun(to, m, reply) : resend(to, m, reply, key))
    .catch((e) => new Response(String(e), { status: 599 }));

// Claims one email in the database, sends it, and puts it back in the queue if that fails.
async function job(kind: "receipt" | "alert", id: string) {
  const claimed = await rpc(`claim_${kind}`, { p_id: id });
  const entry = claimed.ok ? await claimed.json() : null;
  if (!entry) return "nothing to send";
  const sent = kind === "receipt"
    ? await send([entry.email], message(entry), REPLY, id)
    : await send(await team(), alert(entry), entry.email ?? REPLY, `team-${id}`);
  if (sent.ok) return "sent";
  await rpc(`release_${kind}`, { p_id: id, p_error: `${sent.status} ${await sent.text()}` });
  console.error(`${kind} not sent`, sent.status);
  return "not sent";
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("", { status: 405 });
  const { id } = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/.test(id ?? "")) return new Response("", { status: 400 });

  // Checked before claiming, so entries wait in the queue until the key is there.
  if (!env("MAILGUN_API_KEY") && !env("RESEND_API_KEY")) return new Response("email is not set up yet", { status: 503 });

  const [person, staff] = await Promise.all([job("receipt", id), job("alert", id)]);
  const status = [person, staff].includes("not sent") ? 502 : [person, staff].includes("sent") ? 200 : 404;
  return new Response(`person: ${person}, team: ${staff}`, { status });
});
