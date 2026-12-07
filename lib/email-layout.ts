// Shared, email-safe layout for every Thrive email: the portal's alerts and the
// Supabase sign-in emails (built into supabase/templates by
// scripts/build-email-templates.ts). Tables and inline styles only, because
// email clients ignore most CSS. Brand: navy text, green used only for the
// thin rule under the logo, grey for small print.

export const BRAND = { navy: "#0F1F2E", green: "#6BAA3D", grey: "#7A8694", line: "#E3E7EB", bg: "#F3F5F7" };
const FONT = "Inter,'Helvetica Neue',Arial,sans-serif";
const HEAD = "Montserrat,'Helvetica Neue',Arial,sans-serif";

// Set EMAIL_LOGO_URL (a public https PNG, about 360 px wide) to show the logo
// image. Without it the text wordmark is used, which also shows when a mail
// app blocks images.
export function header(logoUrl?: string) {
  const mark = logoUrl
    ? `<img src="${logoUrl}" width="180" alt="Thrive Injury Management &amp; Prevention" style="display:block;border:0;width:180px;max-width:180px;height:auto">`
    : `<div style="font-family:${HEAD};font-size:22px;font-weight:700;letter-spacing:6px;color:${BRAND.navy};line-height:1">THRIVE</div>
<div style="font-family:${FONT};font-size:10px;letter-spacing:2px;color:${BRAND.navy};padding-top:6px;margin-top:6px;border-top:2px solid ${BRAND.green};display:inline-block">INJURY MANAGEMENT &amp; PREVENTION</div>
<div style="font-family:${FONT};font-size:9px;letter-spacing:3px;color:${BRAND.green};padding-top:4px">PREVENT. RECOVER. THRIVE.</div>`;
  return `<tr><td style="padding:28px 32px 20px;border-bottom:1px solid ${BRAND.line}">${mark}</td></tr>`;
}

export function button(href: string, label: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0"><tr><td style="background:${BRAND.navy};border-radius:8px">
<a href="${href}" style="display:inline-block;padding:12px 22px;font-family:${FONT};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px">${label}</a>
</td></tr></table>`;
}

export const p = (html: string, small = false) =>
  `<p style="margin:0 0 14px;font-family:${FONT};font-size:${small ? 13 : 15}px;line-height:1.55;color:${small ? BRAND.grey : BRAND.navy}">${html}</p>`;

export const h1 = (text: string) =>
  `<h1 style="margin:0 0 14px;font-family:${HEAD};font-size:20px;line-height:1.3;font-weight:700;color:${BRAND.navy}">${text}</h1>`;

export function layout(opts: { preheader: string; body: string; footerNote: string; logoUrl?: string }) {
  return `<!doctype html>
<html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Thrive Injury Management &amp; Prevention</title></head>
<body style="margin:0;padding:0;background:${BRAND.bg}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${opts.preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BRAND.bg}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border:1px solid ${BRAND.line};border-radius:12px">
${header(opts.logoUrl)}
<tr><td style="padding:26px 32px 12px">${opts.body}</td></tr>
<tr><td style="padding:16px 32px 26px;border-top:1px solid ${BRAND.line}">
${p(opts.footerNote, true)}
<p style="margin:0;font-family:${FONT};font-size:12px;line-height:1.5;color:${BRAND.grey}">Thrive Injury Management &amp; Prevention · Perth, Western Australia<br><a href="https://thriveinjurymanagement.com.au" style="color:${BRAND.grey}">thriveinjurymanagement.com.au</a></p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}
