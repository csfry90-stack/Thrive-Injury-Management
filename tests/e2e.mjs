// End-to-end check against a local Supabase with the seed data.
// Run: npx supabase db reset && npm run build && npx next start, then node tests/e2e.mjs
import { createRequire } from "node:module";
import { totp } from "./totp.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const SHOTS = process.env.SHOTS || "";
const PW = "ThrivePortal2026!";
let failures = 0;
const check = (ok, msg) => { console.log(`${ok ? "PASS" : "FAIL"} ${msg}`); if (!ok) failures++; };

async function signIn(page, email) {
  await page.goto(`${BASE}/login`);
  await page.fill("#email", email);
  await page.fill("#password", PW);
  await page.click("button:has-text('Sign in')");
  await page.waitForURL(/\/mfa/);
  let secret = null;
  await page.waitForSelector(".secret, #code", { state: "attached" });
  if (await page.locator(".secret").count()) secret = (await page.locator(".secret").textContent()).trim();
  return secret;
}
async function enterCode(page, secret) {
  await page.fill("#code", totp(secret));
  await page.click("button:has-text('Continue')");
  await page.waitForURL((u) => !u.pathname.startsWith("/mfa"));
}
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });

const browser = await chromium.launch();
try {
  // --- Employer: Coastal Logistics ----------------------------------------
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const page = await ctx.newPage();

  await page.goto(`${BASE}/cases`);
  check(page.url().endsWith("/login"), "Signed-out visitors are sent to sign in");
  await shot(page, "01-login");

  await page.fill("#email", "alex.morgan@coastal.example");
  await page.fill("#password", "wrong-password");
  await page.click("button:has-text('Sign in')");
  await page.waitForSelector(".alert.err");
  check(true, "Wrong password is refused");

  const secret = await signIn(page, "alex.morgan@coastal.example");
  check(!!secret, "First sign-in asks to set up an authenticator");
  await shot(page, "02-mfa-setup");
  const locked = await page.request.get(`${BASE}/cases`, { maxRedirects: 0 });
  check(locked.status() === 307 && locked.headers().location.endsWith("/mfa"), "Case pages stay locked until the code is entered");
  await page.fill("#code", "000000");
  await page.click("button:has-text('Continue')");
  await page.waitForSelector(".alert.err");
  check(true, "A wrong code is refused");
  await enterCode(page, secret);
  await page.waitForURL(/\/cases$/);
  check(true, "Employer lands on their cases after the code");
  const rows = await page.locator("tbody tr").count();
  check(rows === 3, `Coastal sees 3 cases (saw ${rows})`);
  const body = await page.textContent("body");
  check(!body.includes("Priya") && !body.includes("Ironbark"), "Coastal sees nothing from Ironbark");
  await shot(page, "03-employer-cases");

  await page.click("text=Jordan Ellis");
  await page.waitForURL(/TH-1042/);
  check((await page.textContent("h1")).includes("Jordan Ellis"), "Case page opens");
  check(!(await page.textContent("body")).includes("Notes and hours"), "Employer has no notes and hours tab");
  await shot(page, "04-employer-case");
  await page.click("a[role=tab]:has-text('Return to work')");
  await page.waitForSelector(".weeks");
  await shot(page, "05-employer-rtw");
  await page.click("a[role=tab]:has-text('Documents')");
  await page.waitForSelector("h2:has-text('Documents')");
  const docs = await page.textContent("main");
  check(!docs.includes("GP report"), "Unshared GP report is hidden from the employer");
  await page.click("a[role=tab]:has-text('History')");
  await page.waitForSelector("ol.tl");

  await page.goto(`${BASE}/cases/TH-1051`);
  check((await page.textContent("body")).includes("Page not found"), "Ironbark's case is not found for Coastal");

  await page.goto(`${BASE}/admin`);
  check((await page.textContent("body")).includes("Page not found"), "Employer can't open the admin side");

  await page.goto(`${BASE}/actions`);
  const before = await page.locator(".row").count();
  await shot(page, "06-employer-actions");
  await page.locator(".row", { hasText: "case conference" }).locator("button:has-text('Confirm')").click();
  await page.waitForFunction((n) => document.querySelectorAll(".row").length === n - 1, before);
  check(true, `Confirming a meeting removes it from Actions (${before} → ${before - 1})`);
  await page.goto(`${BASE}/cases/TH-1042?tab=documents`);
  await page.click("button:has-text('Mark as signed')");
  await page.waitForSelector("text=Done by employer");
  check(true, "Employer can mark the plan as signed");

  await page.goto(`${BASE}/account`);
  await shot(page, "07-employer-account");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/cases/TH-1042`);
  await shot(page, "08-employer-case-phone");
  await page.click("button:has-text('Sign out') >> visible=true").catch(() => {});
  await ctx.close();

  // Signing in again asks for the code, not set-up.
  const ctx1b = await browser.newContext();
  const p1b = await ctx1b.newPage();
  const again = await signIn(p1b, "alex.morgan@coastal.example");
  check(!again, "Second sign-in asks for a code, not a new set-up");
  await ctx1b.close();

  // --- Thrive admin ------------------------------------------------------------
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const a = await ctx2.newPage();
  const camSecret = await signIn(a, "cam@thrive.example");
  await enterCode(a, camSecret);
  await a.waitForURL(/\/admin$/);
  check((await a.textContent("h1")).includes("Cam"), "Cam lands on the dashboard");
  await shot(a, "10-admin-dashboard");
  await a.goto(`${BASE}/admin/cases`);
  check((await a.locator("tbody tr").count()) === 5, "Cam sees all 5 cases");
  await shot(a, "11-admin-cases");

  await a.goto(`${BASE}/admin/cases/TH-1042?tab=thrive`);
  await a.fill("#th", "1.5");
  await a.fill("#ta", "Test entry from automated check");
  await a.click("button:has-text('Log hours')");
  await a.waitForSelector("text=Test entry from automated check");
  check(true, "Cam can log hours");
  await a.fill("textarea[name=body]", "Private test note");
  await a.click("button:has-text('Save note')");
  await a.waitForSelector("text=Private test note");
  check(true, "Cam can add a private note");
  await shot(a, "12-admin-notes-hours");

  await a.goto(`${BASE}/admin/cases/TH-1042?tab=documents`);
  await a.setInputFiles("#file", { name: "rtw-plan-v3.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test") });
  await a.fill("#dn", "Return to work plan (version 3)");
  await a.check("input[type=checkbox][name=shared]");
  await a.click("button:has-text('Upload')");
  await a.waitForSelector("text=Uploaded and shared");
  check(true, "Cam can upload and share a document");
  await shot(a, "13-admin-documents");

  await a.goto(`${BASE}/admin/cases/TH-1042`);
  await a.selectOption("#stage", "5");
  await a.click("button:has-text('Save case')");
  await a.waitForSelector("text=Case updated");
  check((await a.inputValue("#stage")) === "5" && (await a.textContent(".head .pill")).includes("Full duties"), "Cam can change the stage, and the form shows the saved value");
  await shot(a, "14-admin-case");

  await a.goto(`${BASE}/admin/cases/new`);
  await a.selectOption("#ne", { label: "Ironbark Fabrication" });
  await a.fill("#nw", "Sam Example");
  await a.fill("#ni", "Laceration to right forearm");
  await a.click("button:has-text('Open case')");
  await a.waitForURL(/\/admin\/cases\/TH-\d+/);
  check((await a.textContent("h1")).includes("Sam Example"), `New case opens (${a.url().split("/").pop()})`);

  await a.goto(`${BASE}/admin/employers`);
  await a.click("summary:has-text('Add an employer')");
  await a.fill("#en", "Harbour Constructions");
  await a.click("button:has-text('Add employer')");
  await a.waitForURL(/\/admin\/employers\/[0-9a-f-]{36}/);
  await a.fill("#pn", "Robin Example");
  await a.fill("#pe", "robin@harbour.example");
  await a.click("button:has-text('Send invite')");
  await a.waitForSelector("text=Invite sent");
  check(true, "Cam can add an employer and send an invite");
  await shot(a, "15-admin-employer");
  await ctx2.close();

  // --- Coastal sees the new shared document, and the audit log recorded it ---
  const ctx3 = await browser.newContext();
  const p3 = await ctx3.newPage();
  await signIn(p3, "alex.morgan@coastal.example");
  // reuse the authenticator from earlier
  await enterCode(p3, secret);
  await p3.goto(`${BASE}/cases/TH-1042?tab=documents`);
  check((await p3.textContent("main")).includes("version 3"), "Employer sees the newly shared document");
  const href = await p3.locator(".row", { hasText: "version 3" }).locator("a:has-text('View')").getAttribute("href");
  const dl = await p3.request.get(`${BASE}${href}`, { maxRedirects: 0 });
  const signed = dl.headers().location || "";
  check(signed.includes("/storage/v1/object/sign/"), "Document opens through a short-lived signed link");
  const file = await fetch(signed);
  check(file.ok && (await file.text()).startsWith("%PDF"), "The signed link serves the file");
  const gp = await p3.request.get(`${BASE}/documents/00000000-0000-0000-0000-000000000000`, { maxRedirects: 0 });
  check(gp.status() === 404, "Unknown or unshared documents return not found");
  await ctx3.close();

  // --- Invite email arrives and leads to set-password ---------------------------
  const mail = await (await fetch("http://127.0.0.1:54324/api/v1/search?query=to:robin@harbour.example")).json();
  const msgId = mail.messages?.[0]?.ID;
  check(!!msgId, "Invite email was sent");
  if (msgId) {
    const m = await (await fetch(`http://127.0.0.1:54324/api/v1/message/${msgId}`)).json();
    const link = m.HTML.match(/href="([^"]+auth\/confirm[^"]+)"/)?.[1]?.replace(/&amp;/g, "&");
    check(!!link, "Invite email has a set-up link");
    const ctx4 = await browser.newContext();
    const p4 = await ctx4.newPage();
    await p4.goto(link);
    await p4.waitForURL(/set-password/);
    await p4.fill("#password", "NewPassword2026x");
    await p4.fill("#confirm", "NewPassword2026x");
    await p4.click("button:has-text('Save password')");
    await p4.waitForURL(/\/mfa/);
    await p4.waitForSelector(".secret", { state: "attached" });
    const s4 = (await p4.locator(".secret").textContent()).trim();
    await enterCode(p4, s4);
    await p4.waitForURL(/\/cases$/);
    check((await p4.locator("tbody tr").count()) === 0 && (await p4.textContent("main")).includes("Harbour"), "Invited person signs in and sees only their (empty) employer");
    await ctx4.close();
  }
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
