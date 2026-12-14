# Thrive Client Portal

Case tracking for **Thrive Injury Management & Prevention**. Employer clients sign in to follow their injured workers' cases. Thrive staff run every case from the admin side.

- **App:** Next.js, hosted on Netlify as a second site beside thriveinjurymanagement.com.au.
- **Database, sign-in and files:** Supabase, Sydney region, so data stays in Australia.

## How data is kept separate

Injury and claim details are health information under the Privacy Act 1988, so access is enforced by the database, not just the screens.

| Rule | Where it's enforced |
|---|---|
| Each employer only sees its own workers and cases | Row-level security on every table (`supabase/migrations`) |
| Nothing is readable with a password alone. Every sign-in needs an authenticator code | Every policy checks the session's assurance level (`aal2`); the proxy sends people to `/mfa` |
| Private notes, Thrive hours and the audit log are Thrive only | Separate tables with Thrive-only policies |
| Employers see a document only once Thrive shares it | `documents.shared_with_employer`, also checked by the storage policy |
| Employers can't change case data. They can only confirm meetings and mark documents done | No write policies for employers; two narrow database functions |
| Every change, case view and document download is recorded | `audit_events`, written by triggers and functions only. It stores which columns changed, not the values |
| Nobody can sign themselves up | Sign-ups are off. Thrive invites people |
| Idle sessions end | Signed out after 30 minutes without activity (`IDLE_TIMEOUT_MINUTES`) |

`supabase/tests/rls.test.sql` checks these rules (29 tests).

## Run it locally

Needs Node 22 and Docker.

```bash
npm install
npx supabase start          # local database, sign-in and email catcher
cp .env.example .env.local  # paste the publishable and secret keys printed above
npm run dev
```

Open http://localhost:3000. The local seed data is made up. Sign in with any of these, password `ThrivePortal2026!`:

- `cam@thrive.example` (Thrive admin)
- `alex.morgan@coastal.example` (Coastal Logistics)
- `t.brooks@ironbark.example` (Ironbark Fabrication)

The first sign-in asks you to scan a QR code with an authenticator app. Emails (invites, password resets, alerts) land in the local inbox at http://127.0.0.1:54324. For alerts, add `SMTP_HOST=127.0.0.1`, `SMTP_PORT=54325` and a `CRON_SECRET` to `.env.local`.

### Tests

```bash
npm run test:db                         # row-level security tests
npm run build && npx next start &       # then, with a freshly reset database:
npx supabase db reset && node tests/e2e.mjs   # browser test of both portals (needs Playwright)
```

## Going live

Do these once, in order. Nothing here is automated.

1. **Supabase project.** Create a project in Thrive's name, region **Sydney (ap-southeast-2)**. The Pro plan gives daily backups.
2. **Database.** From this folder: `npx supabase link --project-ref <ref>` then `npx supabase db push`. This creates the tables, security rules and the private `case-documents` file bucket.
3. **Sign-in settings** (Supabase dashboard, Authentication):
   - Turn **off** "Allow new users to sign up".
   - Multi-factor: turn on **TOTP** (authenticator app).
   - URL configuration: Site URL `https://<portal address>`, and add `https://<portal address>/**` to redirect URLs.
   - Email templates: copy `supabase/templates/invite.html` into "Invite user" and `recovery.html` into "Reset password".
   - SMTP: connect a sending service such as Resend so emails come from a Thrive address. Supabase's built-in sender is for testing only. Use the same service for the portal's `SMTP_*` settings, which send the alerts.
   - Password policy: minimum 12 characters, upper and lower case letters and digits.
4. **Netlify.** Add a new site from this repository on Thrive's existing Netlify account. Set environment variables from `.env.example` with the live values. Keep `SUPABASE_SECRET_KEY`, `SMTP_PASS` and `CRON_SECRET` secret. The daily alerts job (`netlify/functions/daily-alerts.mts`) runs at 6 am Perth time once the site is deployed.
5. **Domain.** Point the chosen subdomain (for example portal.thriveinjurymanagement.com.au) at the Netlify site.
6. **First admin.** Run `node scripts/create-admin.mjs <email> "<name>"` with the live environment variables. Cam then follows the emailed link.
7. **Employers.** Add each employer in the admin side and invite their contact.

Before real client data goes in: privacy policy and collection notice, consent wording, data breach response plan and retention period. See the platform plan.

## What's in this release

- Sign-in with password plus authenticator code, invites, password reset, idle sign-out.
- Employer portal: case list, case pages (stage, coming up, capacity, return to work chart, suitable duties, meetings, documents, history), actions list, account page.
- Thrive admin: dashboard, all cases with filters, open a case, update stage and details, certificates, return to work weeks, duties, meetings, documents with sharing, history, hours log and private notes, employers and their people.
- Email alerts: a 6 am digest (certificates ending, meetings tomorrow, actions waiting, program reviews, the 12-month obligation ending; Thrive also gets expired certificates and programs needed) plus instant emails for messages, issued programs and shared letters. Each alert is sent once. Emails carry the case number and worker initials only, never health details. Employers can turn their alerts off on their account page.
- Return to work programs: drafted from the latest certificate, the planned weeks and duties; versioned; issued to the employer to sign; worker consultation, agreement and copies recorded; printable page set out for WorkCover WA's IM1 form.
- Messages on each case between the employer and Thrive, plus a Thrive contact log for emails and calls (Thrive only unless shared).
- WA compliance dates on each case: 12-month employment obligation, 28-day dismissal notice, program required or needing amendment, copies, review and certificate dates.
- Letter templates with placeholders filled from the case; letters can be shared with the employer.
- Prevention, for employers and Thrive: a prevention plan for each plan year (filled in from the membership's inclusions, with progress for each kind of work), an activity log of site risk reviews, training, toolbox talks and check-ins (hours logged there go into membership time, which employers see only as monthly totals), a hazard and action register (employers update their own actions and comment; overdue actions and work booked for tomorrow go in the daily email), and prevention documents shared with the employer. `supabase/tests/prevention.test.sql` checks the access rules.

Not yet: forwarding emails into a case automatically (needs an inbound email service), Thrive's response-time standard (placeholders shown), real e-signatures ("Mark as signed" records the employer's confirmation), injured worker access, the real logo.
