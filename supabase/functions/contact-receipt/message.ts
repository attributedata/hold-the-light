export type Entry = { name: string; company?: string; phone?: string; email: string; topics?: string[]; note?: string };

// Anyone can type someone else's address into a form, so web links never get passed on.
// Plain names such as Booking.com stay readable, with an invisible break so mail apps don't turn them into links.
const plain = (s = "") => s.replace(/\b(?:https?:\/\/|www\.)\S+/gi, "[link removed]").replace(/([a-z0-9-])\.([a-z]{2,})/gi, "$1.\u200b$2");
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function message(e: Entry, now = new Date()) {
  const close = now < new Date("2027-01-03T00:00+08:00") ? "Happy holidays," : "Warm regards,";
  const rows = ([
    ["Name", plain(e.name)],
    ["Company", plain(e.company ?? "")],
    ["Mobile", e.phone ?? ""],
    ["Email", e.email],
    ["On your mind", plain((e.topics ?? []).join(", "))],
    ["Your note", plain(e.note ?? "")],
  ] as [string, string][]).filter(([, v]) => v);
  const first = plain(e.name).trim();

  const text = `Hi ${first},

Thank you for playing Hold the light and for writing to us. We've received your note and we'll get back to you soon.

Here's what you sent:

${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}

If anything looks wrong, or you'd like us to delete these details, just reply to this email. If it wasn't you who filled in the form, let us know and we'll remove it.

${close}
The team at Attribute Data
`;

  const html = `<!DOCTYPE html><html lang="en"><body style="margin:0;background:#ffffff;color:#08252d;font:16px/1.6 -apple-system,'Segoe UI',Roboto,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;text-align:left">
<tr><td><img src="https://attributedata.github.io/hold-the-light/card.jpg" width="560" alt="Hold the light" style="display:block;width:100%;height:auto;border-radius:14px"></td></tr>
<tr><td style="padding:24px 4px 0">
<p style="margin:0 0 16px">Hi ${esc(first)},</p>
<p style="margin:0 0 16px">Thank you for playing Hold the light and for writing to us. We&#8217;ve received your note and we&#8217;ll get back to you soon.</p>
<p style="margin:0 0 8px"><b>Here&#8217;s what you sent</b></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:3px solid #ffc845;margin:0 0 20px">
${rows.map(([k, v]) => `<tr><td valign="top" width="120" style="padding:9px 12px 9px 0;border-bottom:1px solid #dfe7e8;color:#4a6067">${k}</td><td valign="top" style="padding:9px 0;border-bottom:1px solid #dfe7e8">${esc(v).replace(/\n/g, "<br>")}</td></tr>`).join("\n")}
</table>
<p style="margin:0 0 16px">If anything looks wrong, or you&#8217;d like us to delete these details, just reply to this email. If it wasn&#8217;t you who filled in the form, let us know and we&#8217;ll remove it.</p>
<p style="margin:0">${close}<br>The team at Attribute Data</p>
</td></tr></table></td></tr></table></body></html>`;

  return { subject: "We've received your note", text, html };
}
