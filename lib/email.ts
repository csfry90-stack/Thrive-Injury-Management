import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { button, layout, p } from "./email-layout";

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
  const list = `<ul style="margin:0 0 6px;padding-left:20px">${items
    .map((i) => `<li style="margin:0 0 10px;font-family:Inter,Arial,sans-serif;font-size:15px;line-height:1.5;color:#0F1F2E">${i.path ? `<a href="${site}${i.path}" style="color:#0F1F2E">${escape(i.text)}</a>` : escape(i.text)}</li>`)
    .join("")}</ul>`;
  const html = layout({
    logoUrl: process.env.EMAIL_LOGO_URL || `${site}/brand/thrive-logo-800.png`,
    preheader: escape(items[0]?.text ?? intro),
    body: p(escape(intro)) + list + button(site, "Open the portal") + (outro ? p(escape(outro), true) : ""),
    footerNote: "You get these emails because you have a Thrive client portal account. You can turn them off on your account page.",
  });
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
