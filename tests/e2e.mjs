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
  const body = await page.innerText("body");
  check(!body.includes("Priya") && !body.includes("Ironbark"), "Coastal sees nothing from Ironbark");
  await shot(page, "03-employer-cases");

  await page.click("text=Jordan Ellis");
  await page.waitForURL(/TH-1042/);
  check((await page.textContent("h1")).includes("Jordan Ellis"), "Case page opens");
  check(!(await page.innerText("body")).includes("Notes and hours"), "Employer has no notes and hours tab");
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
  check((await page.innerText("body")).includes("Page not found"), "Ironbark's case is not found for Coastal");

  await page.goto(`${BASE}/admin`);
  check((await page.innerText("body")).includes("Page not found"), "Employer can't open the admin side");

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

  // Prevention: plan, register, documents. Coastal only sees its own.
  await page.goto(`${BASE}/prevention`);
  const prev = await page.innerText("main");
  check(prev.includes("Your prevention plan") && prev.includes("Toolbox talks") && prev.includes("1 of 4 done"), "Employer sees their prevention plan and progress");
  check(!prev.includes("Henderson") && !prev.includes("Ironbark"), "Coastal sees no prevention work from Ironbark");
  await shot(page, "20-employer-prevention");
  await page.click("a[role=tab]:has-text('Hazards and actions')");
  await page.waitForSelector("h2:has-text('Hazard and action register')");
  const racking = page.locator(".action-row", { hasText: "Unload the bay" });
  check((await racking.innerText()).includes("Overdue"), "An overdue action is flagged");
  const thriveOwned = page.locator(".action-row", { hasText: "physical demands descriptions for storeperson" });
  await thriveOwned.locator("summary").click();
  check((await thriveOwned.locator("select[name=status]").count()) === 0, "Employers can't set the status of Thrive's actions");
  await shot(page, "21-employer-register");
  await racking.locator("summary").click();
  await racking.locator("select[name=status]").selectOption("done");
  await racking.locator("input[name=comment]").fill("Racking repaired by the supplier");
  await racking.locator("button:has-text('Save')").click();
  await page.waitForSelector("summary:has-text('Done (2)')");
  check(true, "Employer marks their action done, and it moves to Done");
  await page.click("a[role=tab]:has-text('Documents')");
  await page.waitForSelector("h2:has-text('Prevention documents')");
  const pdocs = await page.innerText("main");
  check(pdocs.includes("Suitable duties register") && !pdocs.includes("Draft physical demands"), "Employer sees shared prevention documents only");
  await shot(page, "22-employer-prevention-docs");

  // Stage 2: compliance dates, program sign-off, messages, email alerts setting.
  await page.goto(`${BASE}/cases/TH-1042`);
  check((await page.textContent("main")).includes("WA compliance dates"), "Employer sees the WA compliance dates");
  await page.click("a[role=tab]:has-text('RTW program')");
  await page.waitForSelector("h2:has-text('Return to work program, version 1')");
  await shot(page, "05b-employer-program");
  await page.click("button:has-text('Sign as the employer')");
  await page.waitForSelector("button:has-text('Sign as the employer')", { state: "detached" });
  check((await page.textContent("main")).includes("Alex Morgan"), "Employer can sign the return to work program");
  await page.click("a[role=tab]:has-text('Messages')");
  await page.waitForSelector("h2:has-text('Messages with Thrive')");
  check(!(await page.textContent("main")).includes("Liability accepted"), "Logged insurer email stays Thrive only");
  await page.fill("textarea[name=body]", "Automated check message from Alex");
  await page.click("button:has-text('Send')");
  await page.waitForSelector("text=Automated check message from Alex");
  check(true, "Employer can send Thrive a message");
  await shot(page, "05c-employer-messages");

  await page.goto(`${BASE}/account`);
  await page.click("button:has-text('Turn email alerts off')");
  await page.waitForSelector("button:has-text('Turn email alerts on')");
  await page.click("button:has-text('Turn email alerts on')");
  await page.waitForSelector("button:has-text('Turn email alerts off')");
  check(true, "Employer can turn email alerts off and on");
  const acct = await page.innerText("body");
  check(acct.includes("Your membership") && acct.includes("Available this month") && acct.includes("The Thrive Response Standard"), "Employer sees their membership hours and the Response Standard");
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

  // Stage 2: messages, program builder, letters, alerts.
  await a.goto(`${BASE}/admin/cases/TH-1042?tab=messages`);
  const thread = await a.textContent("main");
  check(thread.includes("Liability accepted") && thread.includes("Automated check message from Alex"), "Cam sees the logged email and the employer's message");
  await a.goto(`${BASE}/admin/cases/TH-1042?tab=program`);
  await a.click("button:has-text('Start version 2')");
  await a.waitForSelector("h2:has-text('Draft program, version 2')");
  await a.fill("#pg", "Pre-injury duties, full time, by end of January");
  await a.click("button:has-text('Save draft')");
  await a.waitForSelector("text=Draft saved");
  await shot(a, "16-admin-program-draft");
  await a.click("button:has-text('Issue to the employer')");
  await a.waitForSelector("h2:has-text('Return to work program, version 2')");
  check(true, "Cam can draft and issue a new program version");
  const printHref = await a.locator("a:has-text('Open the IM1 version to print')").getAttribute("href");
  await a.goto(`${BASE}${printHref}`);
  const printed = await a.innerText("body");
  check(printed.includes("IM1") && printed.includes("Pre-injury duties, full time"), "Printable program is set out for IM1");
  await shot(a, "17-program-print");

  await a.goto(`${BASE}/admin/cases/TH-1042?tab=documents`);
  await a.selectOption("select[name=template_id]", { label: "Employer case update" });
  await a.click("button:has-text('Write letter')");
  await a.waitForURL(/\/letters\/.+edit=1/);
  const letterBody = await a.inputValue("#lb");
  check(letterBody.includes("Jordan") && !letterBody.includes("{{"), "Letter is filled in from the case");
  await a.check("input[name=shared]");
  await a.click("button:has-text('Save letter')");
  await a.waitForSelector(".alert.ok");
  check(true, "Cam can write and share a letter from a template");
  await shot(a, "18-letter-edit");

  await a.goto(`${BASE}/admin`);
  await a.click("button:has-text(\"Send today's alerts now\")");
  await a.waitForSelector("text=/Sent \\d+ email|Nothing new to send/");
  check(true, "Cam can send today's alerts now");
  await shot(a, "10b-admin-dashboard-alerts");
  const cronNoAuth = await fetch(`${BASE}/api/cron/daily-alerts`, { method: "POST" });
  check(cronNoAuth.status === 401, "The daily alerts endpoint refuses calls without the secret");

  await a.goto(`${BASE}/admin/cases/new`);
  await a.selectOption("#ne", { label: "Ironbark Fabrication" });
  await a.fill("#nw", "Sam Example");
  await a.fill("#ni", "Laceration to right forearm");
  await a.click("button:has-text('Open case')");
  await a.waitForURL(/\/admin\/cases\/TH-\d+/);
  check((await a.textContent("h1")).includes("Sam Example"), `New case opens (${a.url().split("/").pop()})`);
  const eiText = await a.innerText("body");
  check(eiText.includes("Early intervention") && !eiText.includes("WA compliance dates") && !(await a.textContent(".stages")).includes("Claim lodged"),
    "A case that isn't a claim skips the claim stages and WA compliance dates");
  await shot(a, "14b-admin-early-intervention");

  // Prevention, admin side.
  await a.goto(`${BASE}/admin/prevention`);
  const ap = await a.innerText("main");
  check(ap.includes("Coastal Logistics") && ap.includes("Ironbark Fabrication") && ap.includes("Toolbox talk: driving and loading"), "Cam sees prevention across employers and what's coming up");
  await shot(a, "23-admin-prevention");
  await a.goto(`${BASE}/admin/prevention/20000000-0000-0000-0000-000000000001?tab=activities`);
  await a.click("summary:has-text('Record or book prevention work')");
  await a.selectOption("#nat", "toolbox_talk");
  await a.fill("#nan", "Toolbox talk: reporting discomfort early");
  await a.fill("#nal", "Kewdale");
  await a.fill("#naa", "16");
  await a.fill("#nah", "1.5");
  await a.fill("#nam", "Why early reports matter and how to report.");
  await a.click("button:has-text('Save activity')");
  await a.waitForSelector("text=1.5 h logged to membership time");
  await a.reload();
  check((await a.innerText("main")).includes("Toolbox talk: reporting discomfort early"), "Cam records a toolbox talk with hours");
  await shot(a, "24-admin-prevention-activities");
  await a.goto(`${BASE}/admin/prevention/20000000-0000-0000-0000-000000000001?tab=actions`);
  await a.click("summary:has-text('Add a hazard and action')");
  await a.fill("#nxz", "Trip hazard from shrink wrap offcuts at dispatch");
  await a.fill("#nxx", "Add a bin at the wrapping station and clear offcuts each shift");
  await a.selectOption("#nxr", "medium");
  await a.fill("#nxd", "2027-01-31");
  await a.click("button:has-text('Add to register')");
  await a.waitForSelector("text=Action added to the register");
  check(true, "Cam adds a hazard and action");
  await a.reload();
  check((await a.textContent("main")).includes("Racking repaired by the supplier"), "Cam sees the employer's update on the action");
  await shot(a, "25-admin-register");
  await a.goto(`${BASE}/admin/prevention/20000000-0000-0000-0000-000000000001?tab=documents`);
  await a.setInputFiles("#pfile", { name: "toolbox-talk.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 prevention") });
  await a.fill("#pdn", "Toolbox talk attendance, December");
  await a.selectOption("#pdc", "training_record");
  await a.click("button:has-text('Upload')");
  await a.waitForSelector("text=Uploaded and shared");
  check(true, "Cam uploads and shares a prevention document");
  await a.goto(`${BASE}/admin/employers/20000000-0000-0000-0000-000000000001`);
  check((await a.innerText("main")).includes("Toolbox talk: reporting discomfort early"), "Activity hours appear in the employer's membership time");

  await a.goto(`${BASE}/admin/employers`);
  await a.click(".row:has-text('Coastal') >> text=Details and people");
  await a.waitForSelector("text=Membership time not tied to a case");
  await a.fill("#mh", "0.5");
  await a.fill("#ma", "Phone advice on a manual handling question");
  await a.click("button:has-text('Log membership time')");
  await a.waitForSelector("td:has-text('Phone advice on a manual handling question')");
  check((await a.innerText("body")).includes("Thrive Membership, 31 to 75 staff"), "Cam sees the membership and can log time not tied to a case");
  await shot(a, "15a-admin-membership");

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
  await a.locator(".row", { hasText: "Robin Example" }).locator("button:has-text('Resend invite')").click();
  await a.waitForSelector("text=New invite sent to robin@harbour.example");
  check(true, "Cam can resend an invite");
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
  check((await p3.textContent("main")).includes("Employer case update: Jordan Ellis"), "Employer sees the shared letter");
  await p3.goto(`${BASE}/prevention?tab=documents`);
  const phref = await p3.locator(".row", { hasText: "Toolbox talk attendance" }).locator("a:has-text('View')").getAttribute("href");
  const pdl = await p3.request.get(`${BASE}${phref}`, { maxRedirects: 0 });
  const psigned = pdl.headers().location || "";
  check(psigned.includes("/storage/v1/object/sign/") && (await (await fetch(psigned)).text()).startsWith("%PDF"), "Employer opens the shared prevention document");
  await p3.goto(`${BASE}/prevention?tab=activities`);
  const pv = await p3.innerText("main");
  check(pv.includes("reporting discomfort early") && !pv.includes("h logged"), "Employer sees the new activity but not its hours");
  await p3.goto(`${BASE}/cases/TH-1042?tab=program`);
  check((await p3.textContent("main")).includes("version 2"), "Employer sees the newly issued program");
  await ctx3.close();

  // --- Alert emails reached the employer, without health details ----------------
  const alexMail = await (await fetch("http://127.0.0.1:54324/api/v1/search?query=to:alex.morgan@coastal.example")).json();
  check((alexMail.messages?.length ?? 0) >= 2, `Employer got alert emails (${alexMail.messages?.length ?? 0})`);
  let leaked = false;
  for (const m of alexMail.messages ?? []) {
    const full = await (await fetch(`http://127.0.0.1:54324/api/v1/message/${m.ID}`)).json();
    if (/Lifting|10 kg|Ellis|back strain|wrist|fracture/i.test(full.Text + full.Subject)) leaked = true;
  }
  check(!leaked, "Alert emails carry no health details or full worker names");
  const camMail = await (await fetch("http://127.0.0.1:54324/api/v1/search?query=to:cam@thrive.example")).json();
  check((camMail.messages?.length ?? 0) >= 1, "Cam got an alert email for the employer's message");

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
    // A mail scanner opening the link first must not use it up.
    const scan = await fetch(link);
    check(scan.ok, "Opening the invite link without pressing Continue is harmless");
    await p4.goto(link);
    await p4.click("button:has-text('Continue')");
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
