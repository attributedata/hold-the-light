// Emails the Hold the light tables as CSV files once a day.
// Called by the database with an export id that can't be guessed and works once, so calling this from outside does nothing.
// Needs the MAILGUN_API_KEY secret. MAILGUN_DOMAIN is optional.
const FROM = "Attribute Data <contactus@attributedata.com>";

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

type Row = (string | number | null)[];
const HEADS: Record<string, string[]> = {
  contacts: ["Received (Singapore)", "Name", "Company", "Mobile", "Email", "On their mind", "Their note"],
  feedback: ["Sent (Singapore)", "Rating", "Comment", "What to build next", "Can be quoted", "Name for the quote"],
  tally: ["Name", "Best distance (m)", "Time in the light (%)", "Opened the message from home", "Hidden from the board", "Player code", "First logged (Singapore)", "Best run (Singapore)"],
};
// People type these values, so anything a spreadsheet could run as a formula is turned into plain text.
// Phone numbers are already checked to be digits with an optional plus.
const cell = (v: string | number | null) => {
  let s = v === null ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s) && !/^\+?\d{8,15}$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (head: string[], rows: Row[]) => "\ufeff" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("", { status: 405 });
  const { id } = await req.json().catch(() => ({}));
  if (!/^[0-9a-f-]{36}$/.test(id ?? "")) return new Response("", { status: 400 });
  if (!env("MAILGUN_API_KEY")) return new Response("email is not set up yet", { status: 503 });

  // Who gets it: private.recipients in the database.
  const who = await rpc("team_for", { p_kind: "tables" });
  const to: string[] = who.ok ? await who.json() : [];
  if (!to.length) return new Response("no one to send to", { status: 503 });

  const claimed = await rpc("claim_export", { p_id: id });
  const data = claimed.ok ? await claimed.json() : null;
  if (!data) return new Response("nothing to send", { status: 404 });

  const day = new Date(`${data.day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const line = (k: string, label: string) => `${label}: ${data[k].length} in total, ${data.fresh[k]} new today`;
  const text = `Hold the light on ${day}

${line("contacts", "Contact form")}
${line("feedback", "Feedback")}
${line("tally", "Boats on the tally")}

The full tables are attached as CSV files. They hold people's contact details, so please share them with care.
`;
  const domains = env("MAILGUN_DOMAIN") ? [env("MAILGUN_DOMAIN")] : ["mg.attributedata.com", "attributedata.com"];
  let res = new Response("no domain", { status: 599 });
  try {
    for (const domain of domains) {
      const body = new FormData();
      for (const [k, v] of Object.entries({ from: FROM, to: to.join(", "), subject: `Hold the light tables, ${day}`, text, "o:tracking": "no" })) body.set(k, v);
      for (const k of Object.keys(HEADS)) body.append("attachment", new Blob([csv(HEADS[k], data[k])], { type: "text/csv" }), `hold-the-light-${k}-${data.day}.csv`);
      res = await fetch(`https://api.mailgun.net/v3/${domain}/messages`, {
        method: "POST",
        headers: { Authorization: `Basic ${btoa(`api:${env("MAILGUN_API_KEY")}`)}` },
        body,
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok || ![401, 403, 404].includes(res.status)) break;
    }
  } catch (e) {
    res = new Response(String(e), { status: 599 });
  }
  if (!res.ok) {
    await rpc("release_export", { p_id: id, p_error: `${res.status} ${await res.text()}` });
    console.error("tables not sent", res.status);
    return new Response("not sent", { status: 502 });
  }
  return new Response("sent");
});
