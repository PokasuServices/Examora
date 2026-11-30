# Examora Platform v1.0.0 — Release Notes

**Release date**: 2026-11-30 (feature freeze; tag `v1.0.0`)
**Status**: Frozen. No new features go into 1.0; only fixes, released as 1.0.x. New work is planned
for the next version.

Examora is a licensed coaching platform for design entrance exams (NID, NIFT, UCEED and similar).
The Examora team licenses it to coaching businesses ("clients"); each client runs centres, batches,
mentors, students and parents on it. It is three applications sharing one API:

| App                              | Local address                   | Who uses it                                        |
| -------------------------------- | ------------------------------- | -------------------------------------------------- |
| `apps/web` (Next.js)             | http://localhost:3000           | Public website, students and parents               |
| `apps/admin` (Next.js)           | http://localhost:3002           | Examora team, client admins, coordinators, mentors |
| `apps/api` (NestJS)              | http://localhost:3001           | Everything behind both apps; docs at `/api/docs`   |
| PostgreSQL, Redis, MinIO, ClamAV | Docker (5433, 6379, 9000, 3310) | Data, background jobs, files, virus scanning       |

The illustrated guide, [`docs/guide/Examora-System-Map.pdf`](../../guide/Examora-System-Map.pdf),
shows every role, module, flow and sample login, with a screen-by-screen walkthrough of what each role
sees after signing in.

> An earlier draft of these notes (2026-08-01) described the platform foundation only. Everything
> since then (the student app redesign, the mentor workspace and the thirteen licensing phases) is
> part of 1.0 and is described below.

---

## What's in v1.0.0

### Licensing and organisations (licensing phases 1–3; ADR-0024 to ADR-0026)

- **Multi-tenancy**: every record belongs to one client and most to one centre; a coordinator sees
  only their centre, head office sees all of its centres, nobody sees another client.
- **Examora owner console**: clients, plans (price, limits, modules), per-client overrides, expiry,
  suspension and a client's own web address.
- **Client organisation**: licence usage against limits, centres, moving people and batches between
  centres, centre staff, branding (name, logo, colours).

### Running a centre (phases 4–6; ADR-0027 to ADR-0029)

- **Coordinator tools**: Today page, admissions from website enquiries, timetable (cancel, cover,
  extra class), attendance, leave requests, notices.
- **Fees**: fee plans with instalments, custom fields, numbered receipts, dues, collection, voiding,
  reminders before and after due dates.
- **Parent–teacher meetings**: plan a PTM day, publish, booking by families or staff, reminders,
  mentors' notes shared with families.

### Parents (phases 7, 11, 12; ADR-0030, ADR-0034, ADR-0035)

- Parent logins linked to one or more children, without using a licence seat.
- **My children** and a page per child: attendance and tests, fees, meetings, leave, messages.
- **Family messages** between parents and the centre or the child's mentors.
- **Invite codes**: coordinators make codes or printable slips; parents sign up at `/join`, and a
  parent who already has a login adds another child with a code.

### Payments, tax and messages (phases 8–10; ADR-0031 to ADR-0033)

- **Online fee payment** through each client's own Razorpay account (keys stored encrypted),
  confirmed by signature and webhook, with a practice mode for testing.
- **GST**: tax invoices with per-centre GSTIN and receipt prefix, rate and SAC settings, monthly GST
  report.
- **SMS and WhatsApp alerts** within a monthly allowance per plan, chosen per topic by the client,
  with a log of every text.

### Students

- **Learn**: course dashboard with topic status, favourites and on-hold marks; lessons, practice
  questions and topic quizzes with XP.
- **Practice**: mock tests and past papers; Part A timed aptitude with section timers; Part B
  sketching with uploads, revisions, self, peer and expert ratings; score anatomy, answers with
  explanations, leaderboards, doubts.
- **Daily Quiz** with streaks, leaderboards, awards and catch-up; **Assignments**; **Discuss**
  (community); **Colleges and webinars**; **Rewards**; profile, leave, fees and meetings.

### Mentors and administrators

- **Mentor workspace**: dashboard, Create hub (question, explanation, quiz or mock, assignment,
  notice, daily quiz, shout-out, student report), My content, batches and attendance with Excel
  export, students, review queue (assignments, sketches, doubts, flagged questions).
- Mentors work only within their assigned courses and batches and never delete: deletions and
  fixed-content changes go to the admin's **Approvals**.
- Administrators keep the full platform foundation below.

### Platform foundation (sprints 0–13)

- Identity and access: email/password and Google sign-in, email verification, password reset,
  rotating refresh tokens, sessions, role- and permission-based access, fail-closed guards.
- Content hierarchy, learning progress, question bank and quiz engine, creative assignments with
  rubric review and quarantine-by-default virus scanning.
- Community forums with moderation and reputation; course store with Razorpay, coupons and refunds.
- Notifications in-app, email, SMS, WhatsApp and push, with preferences, templates and broadcasts.
- Analytics, a report builder with CSV/PDF export and scheduled reports; a rule-based recommendation
  engine; a CMS with a publishing workflow.
- **Version in the product**: both apps show "Powered by Examora v1.0.0" at the foot of the
  sidebar, on the sign-in pages and in the website footer. The number comes from `package.json` at
  build time, so a version bump updates it everywhere.
- Production hardening: rate limits, fail-closed CORS, job retries, indexes, Docker images that take
  their public addresses as build arguments.

---

## By the numbers (counted at the freeze)

- **884 automated tests**, all passing: 627 unit and integration, 257 end-to-end. Every test run now
  fails in CI if a test leaves data behind.
- **36 Architecture Decision Records** (`docs/adr/`), **48 database migrations**, **141 data
  models**, **44 API modules**, and over 200 pages (97 page files on the website, 111 in the staff
  workspace).
- **39 open technical-debt items, none release-blocking** (13 P2, 26 P3); see
  `TECHNICAL_DEBT_SUMMARY.md`.

## Sample data and logins (local only)

`pnpm db:seed` creates the sample client Vijay Design Studio (Pune and Nashik centres, 4 batches, 20
students, 20 parents, mentors and coordinators) and a second client, Shree Design Academy. Every
sample account uses the password `a-strong-password-123`. The guide lists every login. With
`NODE_ENV=production` the seed sets up roles and permissions only and never creates these accounts or
the sample content.

## Upgrade / deployment notes

This is the first release, so there is nothing to migrate from. Before deploying anywhere real, work
through `DEPLOYMENT_CHECKLIST.md`, which now includes the licensing-era settings (`SECRETS_KEY`,
`API_PUBLIC_URL`, each client's Razorpay keys and webhook, SMS template registration).

## Known limitations

See `KNOWN_LIMITATIONS.md`. Highlights: no load test, accessibility audit or external penetration
test yet; CI doesn't build or deploy images; no metrics or error tracking beyond structured logs;
and a short list of feature gaps carried into the next version.
