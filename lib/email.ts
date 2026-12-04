import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

// Sends through any SMTP service (for example Resend or Postmark's SMTP).
// Without SMTP settings, emails are logged and skipped, so nothing breaks.
let transport: Transporter | null = null;

function getTransport() {
  if (!process.env.SMTP_HOST) return null;
  transport ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  return transport;
}

const SITE = () => process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// Emails never carry health details: only case references, initials and what
// needs doing, with a link to sign in.
export function renderEmail(intro: string, items: { text: string; path?: string }[], outro?: string) {
  const site = SITE();
  const text = [intro, "", ...items.map((i) => `- ${i.text}${i.path ? `\n  ${site}${i.path}` : ""}`), "", outro ?? `Sign in to the Thrive client portal: ${site}`, "", "Thrive Injury Management & Prevention"].join("\n");
  const html = `<div style="font-family:Inter,Arial,sans-serif;color:#0F1F2E;max-width:560px">
<p style="font-family:Montserrat,Arial,sans-serif;font-weight:700;letter-spacing:.28em;margin:0 0 2px">THRIVE</p>
<p style="font-size:11px;letter-spacing:.14em;color:#7A8694;margin:0 0 18px;padding-top:4px;border-top:2px solid #6BAA3D;display:inline-block">INJURY MANAGEMENT &amp; PREVENTION</p>
<p>${escape(intro)}</p>
<ul style="padding-left:18px">${items.map((i) => `<li style="margin:0 0 8px">${i.path ? `<a href="${site}${i.path}" style="color:#0F1F2E">${escape(i.text)}</a>` : escape(i.text)}</li>`).join("")}</ul>
<p><a href="${site}" style="background:#0F1F2E;color:#fff;padding:9px 16px;border-radius:8px;text-decoration:none;display:inline-block">Open the portal</a></p>
<p style="font-size:12px;color:#7A8694">You get these emails because you have a Thrive client portal account. You can turn them off on your account page.</p>
</div>`;
  return { text, html };
}

export async function sendEmail(to: string, subject: string, body: { text: string; html: string }) {
  const t = getTransport();
  if (!t) {
    console.info(`[email skipped: SMTP not set] to=${to} subject=${subject}`);
    return false;
  }
  try {
    await t.sendMail({ from: process.env.EMAIL_FROM || "Thrive Client Portal <no-reply@thriveinjurymanagement.com.au>", to, subject, ...body });
    return true;
  } catch (e) {
    console.error("[email failed]", e);
    return false;
  }
}
