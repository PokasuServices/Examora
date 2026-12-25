# Examora Platform

AI-powered exam preparation and mentoring platform for design/fashion/architecture/aptitude
entrance exams. Governed by [`documents/00_Master_Development_Guide_Examora_Platform_MDG-00.docx`](documents/00_Master_Development_Guide_Examora_Platform_MDG-00.docx).

> **Version 1.0.0 — frozen on 30 November 2026** (git tag `v1.0.0`). No new features go into 1.0;
> fixes ship as 1.0.x and new work is planned for the next version. Both apps show the version in
> their "Powered by Examora v1.0.0" mark, read from `package.json` at build time. What's in it:
> [release notes](docs/release/v1.0.0/RELEASE_NOTES.md). Before deploying:
> [deployment checklist](docs/release/v1.0.0/DEPLOYMENT_CHECKLIST.md) and
> [known limitations](docs/release/v1.0.0/KNOWN_LIMITATIONS.md). For a tour of every role, module and
> sample login: [the guide (PDF)](docs/guide/Examora-System-Map.pdf).

> **Version 1.1 — in progress.** First piece: **home dashboards**. Every role's home page now opens
> with a welcome band and quick actions, then "Needs your attention": cards for what is overdue or
> waiting, across the modules on the institute's licence. Each card links to where it's dealt with.
> Below them are small charts and today's classes. Red means overdue, amber waiting on you, blue
> coming up, green all clear. The items come from `GET /me/attention`; the pieces are in
> `@examora/ui`. See [ADR-0036](docs/adr/0036-home-dashboards.md).
>
> Second piece: **theme settings**. On Organisation → Branding, an institute picks one of ten
> colours or its own (`#rrggbb`). Examora works out eleven shades from it and keeps white button
> text readable (4.5:1 or more). The institute can also upload its logo (PNG, JPG or WebP, up to
> 512 KB). See [ADR-0037](docs/adr/0037-own-brand-colour-and-logo-upload.md).
>
> Third piece: **one address for everyone**. Staff pages moved to http://localhost:3000/staff, with
> one sign-in for the whole site and a **My account** page for staff (details, password, devices).
> See [ADR-0038](docs/adr/0038-one-address-for-everyone.md).
>
> Fourth piece: **phones and tablets**. Every page of every role was checked at phone (390 px) and
> tablet (768 px) width: nothing scrolls sideways or is cut off. On phones every wide list becomes
> one labelled card per row (`table-stack` in `globals.css`), the timetable lists one day under
> another, form boxes fit their card, and the
> student pages' buttons, tabs and progress bars follow the institute's colour. Sessions also
> got sturdier: two tabs refreshing at once, or a reload mid-refresh, no longer signs you out,
> and a server restart is retried rather than treated as signing out. See
> [ADR-0039](docs/adr/0039-sessions-survive-races-and-restarts.md).

## Quick Start — run Examora on your computer

> The simple version. Developers wanting the details (native setup without Docker, single-app
> modes, etc.) can skip to [Getting Started](#getting-started) further down.

### 1. Install these once

| Tool               | Why                                   | Get it                                                                           |
| ------------------ | ------------------------------------- | -------------------------------------------------------------------------------- |
| **Git**            | Download the code                     | https://git-scm.com                                                              |
| **Node.js 20+**    | Runs the apps                         | https://nodejs.org (choose the "LTS" version)                                    |
| **pnpm**           | Installs the project's packages       | After Node is installed, run: `corepack enable`                                  |
| **Docker Desktop** | Runs the database and helper services | https://www.docker.com/products/docker-desktop — keep it **open** while you work |

### 2. First time only — set everything up

Open a terminal in the project folder and run these one by one:

```bash
pnpm install              # 1. download all packages (takes a few minutes the first time)
cp .env.example .env      # 2. create your settings file (the defaults already work)
docker compose up -d      # 3. start the database and helper services
pnpm db:migrate           # 4. create the database tables and load demo data + demo logins
pnpm dev                  # 5. start the apps
```

Wait until the terminal shows **"Ready"**, then open the links in section 4 below.

### 3. Every time after `git pull` — get the latest changes and run

```bash
git pull                  # get the latest code
pnpm install              # install any new packages
docker compose up -d      # make sure the database is running (safe if it already is)
pnpm db:migrate           # apply any database changes
pnpm dev                  # start the apps
```

To **stop** the apps, press `Ctrl + C` in the terminal. To also stop the database:
`docker compose down` (your data is kept).

### 4. Open in your browser

| What                   | Link                           | Who it's for                                                      |
| ---------------------- | ------------------------------ | ----------------------------------------------------------------- |
| **Examora (everyone)** | http://localhost:3000          | The website, students and parents; its **Log in** page is for all |
| **Staff workspace**    | http://localhost:3000/staff    | Admins, coordinators, mentors and the Examora team (same address) |
| API (for developers)   | http://localhost:3001/api/docs | Backend API documentation; health at http://localhost:3001/health |

The first time you open a page it can take a few seconds to load (the app is preparing it). After
that it's fast.

**How signing in works (one address since 1.1):** open http://localhost:3000, click **Log in**,
choose who you are (**Student**, **Parent**, **Mentor**, **Coordinator** or **Admin**) and sign in.
Students and parents stay on the website; staff are taken to the staff workspace at
http://localhost:3000/staff. It's one sign-in for the whole site, so a staff member's **My account**,
the admin screens on the website and the workspace all open without signing in again. To be two
people at once, use a second browser or a private window. The workspace app itself still runs on
port 3002 behind the site (http://localhost:3002/staff works too); see
[ADR-0038](docs/adr/0038-one-address-for-everyone.md).

### 5. Login details

These accounts are created automatically by `pnpm db:migrate` (section 2). **All use the same
password:**

> Password: **`a-strong-password-123`**

They belong to a sample institute, **Vijay Design Studio (VDS)**, with two centres: **Pune –
Deccan Gymkhana** (head office) and **Nashik – College Road**. Every student has their own
history — lessons done, test scores, daily-quiz streak, attendance and XP — so dashboards and
reports look different for each.

**Admin** — runs both centres. Under **Organisation** in the staff workspace: the licence and how
much of it is used, the centres (add, close, move people and batches between them, add centre
staff), **Branding** (short name, colour, logo) and **Text messages** (which alerts also go to
parents' and students' phones by SMS or WhatsApp). Under **Fees**, besides everything
coordinators do: **Fee plans**, **Fee settings** (online payment, your own fields on fees and
payments, reminders, the receipt's small print) and voiding a wrong or bounced receipt.

| Name           | Email                     | Log in as |
| -------------- | ------------------------- | --------- |
| Meera Kulkarni | `meera.kulkarni@vds.test` | Admin     |

**Coordinators** — run their centre from **Centre** in the staff workspace: **Today** (classes,
new enquiries, leave to decide, attendance concerns), **Admissions** (enquiries from the website
form, walk-ins and calls, then **Admit** into a batch), **Timetable** (cancel a class, give it a
cover mentor, add an extra one), **Attendance**, **Leave requests** and **Notices**. Under
**Fees** they apply fees, take payments and print receipts, follow up dues and count the day's
collection, and follow up **Online payments** that didn't finish. **Parents** gives parents their logins. **Parent meetings** plans PTM days: invite batches, choose who meets parents,
publish, see who has booked, book for a family that phones, remind the rest.

| Name            | Email                      | Centre |
| --------------- | -------------------------- | ------ |
| Rohan Deshpande | `rohan.deshpande@vds.test` | Pune   |
| Sneha Patil     | `sneha.patil@vds.test`     | Nashik |

**Mentors**

| Name         | Email                   | Centre | Batch                               |
| ------------ | ----------------------- | ------ | ----------------------------------- |
| Ananya Iyer  | `ananya.iyer@vds.test`  | Pune   | NID 2027 – Weekend (Pune)           |
| Kabir Mehta  | `kabir.mehta@vds.test`  | Pune   | NIFT 2027 – Evening (Pune)          |
| Farah Sheikh | `farah.sheikh@vds.test` | Nashik | UCEED 2027 – Weekend (Nashik)       |
| Vikram Joshi | `vikram.joshi@vds.test` | Nashik | NID 2027 – Evening (Nashik, online) |

**Students** (log in as Student) and their **parents** (log in as Parent)

| Name           | Email                     | Batch                         | What their data looks like          | Parent login (log in as Parent)                    |
| -------------- | ------------------------- | ----------------------------- | ----------------------------------- | -------------------------------------------------- |
| Aarav Shah     | `aarav.shah@vds.test`     | NID 2027 – Weekend (Pune)     | Topper: high scores, never misses   | `nilesh.shah@vds.test` (Nilesh Shah)               |
| Diya Nair      | `diya.nair@vds.test`      | NID 2027 – Weekend (Pune)     | Steady and consistent               | `lakshmi.nair@vds.test` (Lakshmi Nair)             |
| Ishaan Rao     | `ishaan.rao@vds.test`     | NID 2027 – Weekend (Pune)     | Average                             | `prakash.rao@vds.test` (Prakash Rao)               |
| Kavya Menon    | `kavya.menon@vds.test`    | NID 2027 – Weekend (Pune)     | Struggling with tests               | `suresh.menon@vds.test` (Suresh Menon)             |
| Arjun Bhat     | `arjun.bhat@vds.test`     | NID 2027 – Weekend (Pune)     | At risk: stopped coming 3 weeks ago | `geeta.bhat@vds.test` (Geeta Bhat)                 |
| Saanvi Gupta   | `saanvi.gupta@vds.test`   | NID 2027 – Weekend (Pune)     | Joined last week                    | `rajat.gupta@vds.test` (Rajat Gupta)               |
| Vihaan Reddy   | `vihaan.reddy@vds.test`   | NIFT 2027 – Evening (Pune)    | Steady                              | `srinivas.reddy@vds.test` (Srinivas Reddy)         |
| Myra Kapoor    | `myra.kapoor@vds.test`    | NIFT 2027 – Evening (Pune)    | Topper                              | `anjali.kapoor@vds.test` (Anjali Kapoor)           |
| Advait Joshi   | `advait.joshi@vds.test`   | NIFT 2027 – Evening (Pune)    | Average                             | `mandar.joshi@vds.test` (Mandar Joshi)             |
| Tara Fernandes | `tara.fernandes@vds.test` | NIFT 2027 – Evening (Pune)    | Average                             | `clara.fernandes@vds.test` (Clara Fernandes)       |
| Neil Kulkarni  | `neil.kulkarni@vds.test`  | NIFT 2027 – Evening (Pune)    | Struggling                          | `shubhangi.kulkarni@vds.test` (Shubhangi Kulkarni) |
| Zara Khan      | `zara.khan@vds.test`      | NIFT 2027 – Evening (Pune)    | Steady                              | `imran.khan@vds.test` (Imran Khan)                 |
| Reyansh Pawar  | `reyansh.pawar@vds.test`  | UCEED 2027 – Weekend (Nashik) | Topper                              | `sandeep.pawar@vds.test` (Sandeep Pawar)           |
| Anika Jadhav   | `anika.jadhav@vds.test`   | UCEED 2027 – Weekend (Nashik) | Average                             | `swati.jadhav@vds.test` (Swati Jadhav)             |
| Om Shinde      | `om.shinde@vds.test`      | UCEED 2027 – Weekend (Nashik) | Struggling                          | `dattatray.shinde@vds.test` (Dattatray Shinde)     |
| Riya Chavan    | `riya.chavan@vds.test`    | UCEED 2027 – Weekend (Nashik) | Steady                              | `vaishali.chavan@vds.test` (Vaishali Chavan)       |
| Yash More      | `yash.more@vds.test`      | NID 2027 – Evening (Nashik)   | Average                             | `ganesh.more@vds.test` (Ganesh More)               |
| Ira Bhosale    | `ira.bhosale@vds.test`    | NID 2027 – Evening (Nashik)   | Steady                              | `prajakta.bhosale@vds.test` (Prajakta Bhosale)     |
| Aditya Wagh    | `aditya.wagh@vds.test`    | NID 2027 – Evening (Nashik)   | At risk                             | `kishor.wagh@vds.test` (Kishor Wagh)               |
| Navya Gaikwad  | `navya.gaikwad@vds.test`  | NID 2027 – Evening (Nashik)   | Joined last week                    | `rupali.gaikwad@vds.test` (Rupali Gaikwad)         |

**Leave:** students ask from **Leave** in their menu on the website; mentors and coordinators from
**My leave**. The centre's coordinator approves it, and approved days count as excused, not absent.
The website also has an **Enquire** page (http://localhost:3000/enquire) that sends enquiries to
the chosen centre's Admissions list.

**Fees:** every student has a fee with instalments, and their payments match their story above
(toppers paid in full, steady students on time, the struggling and at-risk ones are overdue; Kavya
Menon's cheque bounced). Students see theirs, with printable receipts, under **Fees** on the
website. Receipts are numbered per centre and financial year, e.g. `PUNE-DG/26-27/0007`.
Reminders go out every morning at 9 to students with something due.

**GST:** VDS is GST-registered (sample GSTINs for both centres), with GST on at 18% and fees
quoted including it. Every new payment is a **Tax invoice** numbered like `PDG/2627/00024`,
showing the taxable value, CGST and SGST; receipts issued before that stay as they were. Staff
find the month's figures for GST returns under **Fees → GST report**; head office changes GST
under **Fees → Fee settings**.

**Online fee payment:** students and parents can pay a fee from their own login (**Pay online**
on the fee card). VDS is set up in **practice mode**, so no money moves: pick an amount, then
**Pay** or **Make it fail**. The receipt appears straight away. A real client enters its own
Razorpay keys under **Fees → Fee settings**, and fees go straight to its account. **Fees → Online
payments** shows every online payment, including two that didn't finish (Kavya's father closed the
window; Aarav's bank declined).

**Text messages:** VDS texts parents about absences, fees, meetings and leave, and texts students
their fee reminders. Until Twilio keys are set in `.env`, each text is written to the API's log
(look for `[stub-sms]`) instead of being sent. Meera sees the month's texts and the latest ones
under **Organisation → Text messages**.

**Parent–teacher meetings:** Pune has a PTM coming up on Saturday, with 7 families booked and 5
not yet. Students book their parents a time under **Parent meetings** on the website. Mentors see
who is coming under **Parent meetings** in their workspace and, after the meeting, mark who came
and write notes, which they can share with the family. Nashik held one two weeks ago, with notes;
Reyansh Pawar can see his. Another is still a draft.

**Parents** sign in on the website as **Parent** and see each child: attendance, test results, fees
and receipts, parent–teacher meetings (they can book) and leave (they can ask). They also get the
important news: absences, fee receipts and reminders, PTM invitations and reminders, leave decisions
and centre notices sent to parents. Try `suresh.menon@vds.test` (Kavya Menon's father: overdue fee,
bounced cheque, a PTM booked). Coordinators give parents logins under **Centre → Parents**.

**Parents can also sign themselves up** with an invite code from the centre: at
http://localhost:3000/join, or **Join with your child's invite code** on the Parent sign-in. Try the
code `NAVY-A234` (Navya Gaikwad's father, Nashik). Coordinators make codes, one at a time or as
printable slips, under **Centre → Parents**; a parent who already has a login adds another child
from **My children**.

**Family messages:** parents write to the centre from their child's page (**Messages** tab). The
child's mentors and the centre's coordinators answer under **Family messages** in the staff
workspace; the parent is told, by text too. Try it as Ananya Iyer: Kavya's father wrote back about her
tests, and Arjun's mother is waiting for an answer.

**Examora team (platform owner)** — `owner@examora.test`, signs in at http://localhost:3000/staff/login.
Manages clients, plans, licences, branding and each client's own web address.

**Each client has its own website.** http://localhost:3000 shows the default client (VDS, in
teal). To see another client's site, open it once with `?client=` and its code — for example
http://localhost:3000/?client=shree shows Shree Design Academy (in rose), and students who sign up
there join Shree. The browser remembers the choice; http://localhost:3000/?client= forgets it. A
client with its own web address (set in the owner console) needs no link.

These are **sample accounts for local use only** — they are never created on the live (production)
site. Tip: use the ☀️/🌙 button in the top bar to switch between light and dark mode.

<details>
<summary>Older sample accounts (still created, for automated tests and older examples)</summary>

| Role          | Email                                                                   |
| ------------- | ----------------------------------------------------------------------- |
| Student       | `student@examora.test`                                                  |
| Mentor        | `mentor@examora.test`                                                   |
| Administrator | `admin@examora.test`                                                    |
| Second client | `admin@shree.test`, `mentor.pune@shree.test`, `student.pune@shree.test` |

</details>

**Want lots of test data?** To fill the app with hundreds of students, orders, quiz attempts,
assignment submissions, forum posts and notifications (great for testing lists, filters,
dashboards and the reviewer queue), run:

```bash
pnpm db:seed:bulk          # about 200 students (takes ~30 seconds)
pnpm db:seed:bulk:large    # about 1000 students
pnpm db:seed:bulk:clean    # remove all of it again (the accounts above are kept)
```

This also adds two more logins (same password): `reviewer@examora.test` (has a full review queue)
and `guardian@examora.test`, plus numbered accounts like `student0001@bulk.examora.test`,
`mentor001@bulk.examora.test` and `admin01@bulk.examora.test`.

### 6. Something not working?

| Problem                                                              | Fix                                                                                                                                                                                            |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docker` command fails / "cannot connect to Docker"                  | Open **Docker Desktop** and wait until it says it's running, then try again.                                                                                                                   |
| "Port 3000 is already in use"                                        | Another program is using that port. Close it (or restart your computer) and run `pnpm dev` again.                                                                                              |
| Every page shows an error (500) after a `git pull`                   | Stop with `Ctrl + C` and run `pnpm dev` again.                                                                                                                                                 |
| Login says the email or password is wrong                            | Run `pnpm db:seed` — it recreates the sample accounts and resets their password. Also check you chose the right role (Student, Mentor, …) on the login page.                                   |
| Website shows **"API: unreachable"** or data doesn't load            | The backend is still starting — wait 10–20 seconds and refresh. If it persists, restart `pnpm dev`.                                                                                            |
| `pnpm dev` fails with `spawn UNKNOWN` (Windows)                      | Windows **Smart App Control** blocks `turbo.exe` because it isn't signed. Run `pnpm dev:direct` instead: it starts the same apps without turbo, and keeps your Windows protection on.          |
| `pnpm` is not recognised                                             | Run `corepack enable` once (needs Node.js installed first), then open a new terminal.                                                                                                          |
| `docker compose up` says a port is already allocated                 | Another project uses it. In `.env` change the `*_PORT` value **and** the matching URL (`DATABASE_URL`, `REDIS_URL`, or `S3_ENDPOINT` for `MINIO_PORT`).                                        |
| Uploaded files won't download / seed says "S3/MinIO unavailable"     | `S3_ENDPOINT` in `.env` must use the same port as `MINIO_PORT`. Fix it, then run `pnpm db:seed` again.                                                                                         |
| Starting a quiz/assignment says "quizId/assignmentId must be a UUID" | Your local database has demo data from an older seed. Reset it (local demo data only): `pnpm --filter @examora/database migrate:reset --force`, then `pnpm db:seed:bulk` if you use bulk data. |

## Status

**Sprint 13 — Production Readiness (complete). Examora v1.0.0 — feature development is complete.**
The Release Readiness Sprint: no new business features, only architecture/performance/security
review and safe fixes ahead of v1.0.0. Every genuine issue found was either fixed or explicitly
tracked, not silently dropped:

- **Security**: no rate limiting existed anywhere in the API (including login/register) — added
  globally via `@nestjs/throttler` (100 req/min default, 5/min on auth endpoints), with a dedicated
  e2e test proving the real 429 behavior. CORS silently fell back to reflecting any origin with
  credentials when `CORS_ORIGINS` was unset — now fails closed (refuses to boot) in production
  instead. Three background job queues (CMS scheduled publish, scheduled reports, scheduled
  notifications) had no retry policy and now match the existing malware-scan/notification-delivery
  queues' retry-with-backoff pattern.
- **Architecture**: full circular-dependency and DI audit across all 23 backend modules — clean,
  no cycles found. Two genuinely-unused cross-module exports removed.
- **Performance**: six missing indexes added where query shape and existing indexes didn't line up;
  the deepest N+1 fan-out patterns (analytics dashboards) were audited and documented (TD-046) rather
  than risk a same-day rewrite of heavily-relied-upon, previously-tested code.
- **DevOps**: found and fixed two real bugs that meant none of the three Docker images had ever
  actually built successfully before this sprint (TD-010) — verified via real `docker build`/
  `docker run` against docker-compose Postgres/Redis/MinIO, including a full `/health` check against
  live containers.
- **Documentation**: this README, every ADR, the Sprint Backlog, Technical Debt Register, Decisions
  & Assumptions log, and Swagger annotations are all synchronized with the codebase's current state.

676 automated tests pass (420 unit/integration + 256 e2e). See
[ADR-0023](docs/adr/0023-production-readiness-hardening.md) for the full design of every fix, and
`docs/release/v1.0.0/` for the Release Notes, Production Readiness Report, Architecture Health
Report, Technical Debt Summary, Known Limitations, and Deployment Checklist.

**Sprint 12 — CMS & Publishing Workflow (complete).** Draft → Review → Approval → Publish → Archive
for Landing Pages, Static Pages, FAQ, Announcements, and Banners — one shared state-machine and
version-history engine (`assertValidCmsTransition`, `CmsVersioningService`) reused by all four
content-type services rather than four separate implementations. Content Version History, Compare
Versions, and Restore Version are backed by one generic `CmsContentVersion` table keyed by
`(contentType, contentId)`. Scheduled Publish/Unpublish fires via a one-time delayed BullMQ job per
content item (`CmsSchedulingProcessor`, mirroring Sprint 9's notification-scheduling pattern); Preview
Mode is the admin `GET :id` route returning content regardless of workflow status, not a separate
mechanism. The Media Library reuses Sprint 5's presigned-upload storage and malware-scan ports
end-to-end — every upload is quarantined until scanned CLEAN — and tracks Asset Reuse for banners'
`imageAssetId`. Public reads (`@Public()`) only ever serve PUBLISHED content; admin authoring is
gated by new `cms:manage`/`cms:publish` permissions (ADMINISTRATOR-only for now — see TD-045). Lives
at `/pages/[slug]`, `/faq`, `/announcements` (public, `apps/web`) and `/cms/*` (`apps/admin`). See
[ADR-0022](docs/adr/0022-cms-and-publishing-workflow.md) for the full design, and D-57 for how this
sprint's content diverged from the previously-planned Sprint 12.

**Sprint 11 — AI Recommendation Engine (complete).** A rule-based personalization layer — no
external AI services, no ML — built as a `RecommendationsModule` that scores existing platform data
with deterministic weighted signals and attaches a plain-English `reason` to every result. Two of
seven recommendation surfaces are pure reuse: Continue Learning delegates directly to
`ProgressService.listContinueLearning()` (Sprint 3), and every personalization signal the kickoff
named (learning progress, quiz/assignment performance, enrollment) comes straight from
`StudentAnalyticsService` (Sprint 10) rather than new queries. The rest — Course Recommendations,
Similar Courses, Learning Path Recommendations, Quiz Recommendations, Assignment Recommendations,
and Related Community Discussions — are thin rule layers over existing catalog/search services
(`CatalogService`, `QuizCatalogService`, `AssignmentCatalogService`, `CommunitySearchService`).
Mentor Feedback contributes only as a recency signal (a small score boost on Continue Learning when
a mentor has left recent feedback) — never its text content. A new `RecommendationFeatureFlag` model
lets an admin disable any recommendation type platform-wide, fail-closed to an empty list rather than
an error. Gated by `recommendations:read:own` (every student, their own data) and
`recommendations:admin` (ADMINISTRATOR, feature-flag management). Lives at `/recommendations`
(student, `apps/web`) and `/feature-flags` (`apps/admin`). See
[ADR-0021](docs/adr/0021-ai-recommendation-engine.md) for the full design, and D-56 for how this
sprint's content diverged from the previously-planned Sprint 11.

**Sprint 10 — Analytics & Reporting (complete).** A read-only aggregation layer — no new business
logic, no duplicated queries — built as a non-`@Global()` `AnalyticsModule` that imports and reuses
existing services (`ProgressService`, `SubmissionsService`, `MentorAssignmentService`,
`MentorProfilesService`, etc.) across three permission tiers: `analytics:read:own` (every
authenticated user, their own data — learning progress, course completion, quiz/assignment
performance, timeline, activity, achievements), `analytics:mentor` (MENTOR role, their assigned
students only — student progress, performance trends, workload, engagement), and `analytics:admin`
(ADMINISTRATOR, platform-wide — user growth, enrollment, revenue, course/mentor performance,
community, notification delivery, assignment/quiz analytics). The Report Builder runs any of ten
report types with date filters and streams CSV/PDF exports on demand (no persistence); Scheduled
Reports is a real BullMQ `upsertJobScheduler`/`removeJobScheduler`-backed repeatable-job foundation
with a run-now convenience action, though the generated file isn't yet attached to its completion
email (TD-042). Charts (`recharts`) and dashboard cards live at `/analytics` (student, `apps/web`),
`/mentor-analytics` (`apps/admin`), and `/analytics` + `/reports` (admin, `apps/admin`). See
[ADR-0020](docs/adr/0020-analytics-and-reporting.md) for the full design. Builds on Sprint 9
(Notification, Communication & Engagement), whose notification-delivery analytics this sprint
surfaces on the admin dashboard.

**Sprint 9 — Notification, Communication & Engagement (complete).** A cross-cutting
`NotificationModule` (`@Global()`, mirroring `AuditModule`) gives every other module a single
`NotificationsService.enqueue()` call to fire notifications through — Email (AWS SES), SMS/WhatsApp
(Twilio), Browser Push (Web Push/VAPID), and always an in-app Notification Center entry; Mobile Push
is an adapter-interface stub only (ADR-0004). Every unconfigured channel logs instead of sending and
reports success rather than throwing — unlike payments, no money is on the line. Delivery follows the
COMM-MERGED delivery-state taxonomy (`Queued → Sent → Delivered → Opened → Clicked → Acknowledged`,
plus `Failed`/`Retried`/`Suppressed`) via two BullMQ queues (immediate delivery with
exponential-backoff retry, and deferred whole-notification scheduling); a delivery that exhausts its
retries records a DLQ audit entry and, for WhatsApp, escalates to a fallback SMS delivery. User
preferences (channel opt-in/out, category mute, DND window, digest mode, language, timezone) suppress
non-transactional sends only — transactional notifications (email verification, password reset,
security alerts, payment/refund confirmations) always go through. `ConsoleMailerService`/`MailerPort`
(TD-013) is retired outright, replaced by the same `enqueue()` path used everywhere else. Wired into
Authentication (registration, email verification, password reset, new-device security alert),
Enrollment, Payments/Refunds, Assignments (review published + a due-date reminder proving the
scheduled-notification capability), Mentor assignment, and Community (reply received, answer
accepted, moderation action). Students get a Notification Center, preferences page, and Web Push
opt-in; admins get a delivery-tracking dashboard, a broadcast/announcement composer, and template
management. See [ADR-0019](docs/adr/0019-notification-communication-engagement.md) for the full
design. Builds on Sprint 8 (Commerce, Enrollment & Payments: course pricing, Razorpay checkout,
entitlement gating, coupons, refunds), Sprint 7 (Community & Discussion Module: forums, doubt
resolution, reputation, moderation), Sprint 6 (Mentor Management: mentor profiles, history-preserving
mentor↔student assignment, Student 360, mentor workflow), Sprint 5 (Creative Assignment Engine:
assignment authoring/templates, presigned upload + quarantine-by-default malware scanning, rubric
review), Sprint 4 (Assessment & Quiz Engine: question bank, quiz authoring, timed autosaving
attempts, automatic scoring, attempt monitoring), Sprint 3 (Learning Engine: published-only catalog,
lesson viewer/completion, progress dashboard), Sprint 2 (Course Management: the
`Category → Course → Subject → Topic → Module → Lesson` content hierarchy, DRAFT/PUBLISHED/ARCHIVED
workflow, CRUD/reorder APIs, admin content UI), and Sprint 1 (Authentication & Identity:
registration, email verification, login/logout, refresh rotation, password reset, sessions, RBAC +
permissions, profiles, Google OAuth, consent, audit). A general-purpose daily/quiz-reminder cron
engine is deferred (TD-041); a dedicated non-admin MODERATOR role, full-text search, real
gateway-side refund settlement, and multi-tier/promotional pricing remain deferred (see
TD-030/TD-031/TD-036/TD-037). AI recommendation quality is untuned — no click-through/effectiveness
tracking exists yet (TD-044). Event scheduling, the college directory, consented enquiry sharing,
remaining admin workflows, the creative community gallery, AI chatbot/tutor/content/question
generation/grading/moderation, and further CMS enhancements are not started. See
[`docs/roadmap/SPRINT_BACKLOG.md`](docs/roadmap/SPRINT_BACKLOG.md) for the full plan.

> Malware scanning and object storage run against real ClamAV/S3-compatible (MinIO) adapters in
> dev/prod, but every automated test uses fake in-memory adapters instead (ADR-0015) — the real
> adapters are only manually verified, not CI-covered (TD-027). Razorpay follows the same pattern
> (TD-038): `RazorpayGatewayService` is the real adapter, `FakePaymentGatewayService` backs every
> automated test. Email/SMS/WhatsApp/Web Push follow the same pattern again (Sprint 9): the real
> adapters run in dev/prod, unconfigured ones log-and-succeed, and automated tests exercise the real
> code paths against unconfigured (stub) adapters rather than fakes, since a "not configured" branch
> is itself part of the contract.

### Local development demo accounts

`pnpm db:migrate` runs `prisma migrate dev` and then `database/prisma/seed.ts` (explicitly chained
in the root `db:migrate` script — Prisma's own `package.json#prisma.seed` auto-seed hook exists but
isn't reliably triggered by every `migrate dev` invocation, so this doesn't depend on it). The seed
creates three demo accounts **plus realistic, interconnected demo content** across every major
module, so a fresh clone is immediately usable end-to-end — not just logged-in-with-nothing-to-see.
**Identical** whether you're running Docker or native Postgres infra; both run the exact same seed
script against the schema, there is no Docker-specific setup.

| Role                        | Email                  | Password                                              |
| --------------------------- | ---------------------- | ----------------------------------------------------- |
| ADMINISTRATOR               | `admin@examora.test`   | `DEV_SEED_PASSWORD` (default `a-strong-password-123`) |
| MENTOR (with MentorProfile) | `mentor@examora.test`  | `DEV_SEED_PASSWORD`                                   |
| STUDENT                     | `student@examora.test` | `DEV_SEED_PASSWORD`                                   |

Override the password by setting `DEV_SEED_PASSWORD` before running `pnpm db:migrate`. The seed is
idempotent (`upsert`, keyed by deterministic ids for rows with no natural unique field) and safe to
re-run — it will not duplicate accounts or content, and re-running it resets the demo accounts'
password to whatever `DEV_SEED_PASSWORD` (or the default) currently says.

Demo content seeded alongside the accounts (see `seedCourseContent`/`seedAssessments`/etc. in
`seed.ts` for exact details): a 4-course content hierarchy (3 published + 1 draft, spanning two
categories) with the demo student enrolled and partway through several lessons; a scored quiz
attempt; a fully reviewed creative-assignment submission with rubric scores; a mentor↔student
assignment with notes/tasks/feedback/a logged meeting; forum categories/boards/threads/replies/a
moderation report; a handful of notifications; a few published CMS pages/FAQ/announcement/banner;
and a real paid-course purchase (Order → Payment → Invoice → Enrollment) plus a second pending
order. Recommendations need no seed data of their own — they're computed live from this same
Course/Enrollment/Progress data (`CourseRecommendationService`), not stored.

**None of this is ever created in production.** The entire demo-user-and-content block in
`seed.ts` is skipped whenever `NODE_ENV=production` — only the Role/Permission/RolePermission
seeding (unrelated to user accounts or mock data) still runs there, and a clear log line explains
what was skipped and why.

### Bulk / volume test data (optional)

`database/prisma/seed-bulk.ts` is an optional layer on top of `seed.ts` for thorough testing.
`pnpm db:seed:bulk` runs the regular seed first, then adds (medium scale; `SEED_SCALE=small|medium|large`
or `pnpm db:seed:bulk:large`):

- **Users** — 200 students (mixed ACTIVE / PENDING_VERIFICATION / INACTIVE / SUSPENDED / ARCHIVED,
  sign-ups spread over 6 months, awkward names: very long, accented, Devanagari, missing), 10 mentors,
  4 reviewers, 25 guardians linked via `guardianEmail`, 2 admins, consent history.
- **Commerce** — enrollments across the catalog; orders in every status (paid, failed→retried,
  pending, cancelled, refunded, partially refunded), refund requests pending/denied/processed,
  expired enrollments, and 7 `BULK*` coupons (active, expired, maxed out, inactive, future).
- **Learning & quizzes** — lesson progress (none / partial / complete / stalled "at-risk"), a
  per-subject question bank, practice tests, timed mock exams with sections + negative marking,
  a draft and an archived quiz, and ~550 attempts (submitted, auto-submitted, in progress).
- **Assignments** — 28 assignments (closed, upcoming, due within 36h, no deadline, draft, archived,
  no subject, very long brief) with rubrics and templates; ~620 submissions through the whole
  workflow: draft → submitted (unassigned and assigned) → under review (draft, partially scored
  review) → approved / revision requested → resubmitted v2/v3, late submissions, comment threads,
  and files in every scan state. `mentor@examora.test` and `reviewer@examora.test` each get a
  populated review queue.
- **Mentoring, community, notifications, CMS** — mentor assignments (with reassignment history,
  one over-capacity mentor and one idle mentor), notes/tasks (incl. overdue)/feedback/meetings;
  ~120 forum threads with nested replies, accepted answers, likes, reports, hidden/locked/pinned
  posts and a 45-reply thread; ~2,500 notifications with per-channel delivery states and
  preferences; CMS items in every workflow state with version history; scheduled reports; audit log.

It's deterministic and idempotent (re-running inserts nothing new), consistent with the API's
rules (published reviews score every criterion, paid orders have a captured payment + invoice,
reputation totals match the ledger, etc.), and `pnpm db:seed:bulk:clean` removes exactly what it
created (`@bulk.examora.test` users, `bulk-` slugs, `BULK` coupons). To switch scale, clean first.
Like `seed.ts`, submission files marked CLEAN are only recorded when they were really uploaded to
S3/MinIO, so make sure `S3_ENDPOINT` points at this project's MinIO (`MINIO_PORT`). Never runs with
`NODE_ENV=production`.

To create an _additional_ administrator beyond the seeded ones, self-register normally (always
grants STUDENT) and promote directly in the database:

```sql
UPDATE user_roles SET role_id = (SELECT id FROM roles WHERE name = 'ADMINISTRATOR')
WHERE user_id = (SELECT id FROM users WHERE email = 'you@example.com');
```

Then re-login to pick up the new role, and visit the staff workspace at http://localhost:3000/staff.

## Repository Structure

```
apps/
  web/        Student & public-facing Next.js app
  api/        NestJS backend API
  admin/      Admin portal Next.js app
packages/
  ui/          Shared React component library
  shared/      Shared business constants/logic
  types/       Shared TypeScript types/DTOs
  utils/       Shared utilities
  auth-client/ Shared React auth context + API client (AuthProvider/useAuth) for web + admin
database/     Prisma schema, migrations, seed (workspace package @examora/database)
docs/         ADRs, roadmap, checklists, decisions log — see below
infra/        Infrastructure as code (added from Sprint 2+)
scripts/      Build/maintenance scripts
documents/    Governing specification documents (source of truth for requirements)
screens/      Competitor reference screenshots — functional reference ONLY, see ADR-0008
```

## Documentation

- [`docs/guide/Examora-System-Map.pdf`](docs/guide/Examora-System-Map.pdf) — the system map: apps and
  ports, roles, modules, flows, every sample login, and a walkthrough of what each role sees after
  signing in (HTML source beside it; print it to A4 PDF from Chrome to refresh)
- [`docs/adr/`](docs/adr/) — Architecture Decision Records
- [`docs/roadmap/IMPLEMENTATION_ROADMAP.md`](docs/roadmap/IMPLEMENTATION_ROADMAP.md) — phase-level plan
- [`docs/roadmap/SPRINT_BACKLOG.md`](docs/roadmap/SPRINT_BACKLOG.md) — sprint-by-sprint backlog
- [`docs/DEVELOPMENT_CHECKLIST.md`](docs/DEVELOPMENT_CHECKLIST.md) — DoR/DoD and per-feature checklists
- [`docs/TECHNICAL_DEBT_REGISTER.md`](docs/TECHNICAL_DEBT_REGISTER.md) — tracked shortcuts and gaps
- [`docs/DECISIONS_AND_ASSUMPTIONS.md`](docs/DECISIONS_AND_ASSUMPTIONS.md) — decisions/assumptions log

## Prerequisites

- Node.js >= 20 (see `.nvmrc`)
- pnpm >= 9 (`corepack enable` will pick up the pinned version from `package.json#packageManager`)
- Infrastructure (Postgres required; Redis/MinIO/ClamAV strongly recommended) — **either**:
  - Docker + Docker Compose (easiest — docker-compose.yml provisions all four), **or**
  - Postgres, Redis, MinIO (or any S3-compatible store), and optionally ClamAV installed natively.
    Docker is infrastructure convenience only — it is never required for the app code itself to
    compile or run; `apps/web`/`apps/api`/`apps/admin` always run on the host via `pnpm dev` either
    way (docker-compose only ever provisions infra, never the apps).

Which infra services are actually required depends on what you're doing:

| Service    | Required to boot apps/api?           | What breaks without it                                                    |
| ---------- | ------------------------------------ | ------------------------------------------------------------------------- |
| PostgreSQL | **Yes** — Prisma connects at startup | App won't start                                                           |
| Redis      | No — connects lazily                 | BullMQ background jobs, rate limiting, sessions/cache degrade             |
| MinIO / S3 | No                                   | Any upload feature (assignments, CMS assets, community attachments) fails |
| ClamAV     | No — fully optional                  | Uploaded files never clear malware scanning (see ADR-0015)                |

## Getting Started

### Mode A — Docker infra (recommended if you have Docker)

```bash
pnpm install
cp .env.example .env          # fill in local values; the defaults already match docker-compose
docker compose up -d          # starts Postgres, Redis, MinIO (add `clamav` too for real malware scanning — optional, see TD-027)
pnpm db:migrate                # applies Prisma migrations
pnpm dev                       # runs api (3001), web (3000), admin (3002, served at 3000/staff)
```

### Mode B — Native/local infra (no Docker)

```bash
pnpm install
cp .env.example .env          # then edit values to match your native services — see the comments
                               # in .env.example, especially POSTGRES_PORT/DATABASE_URL (Docker
                               # defaults to 5433 specifically to avoid clashing with a native
                               # Postgres install's standard 5432)
# install/start Postgres yourself; Redis/MinIO/ClamAV as needed per the table above
pnpm db:migrate
pnpm dev
```

Both modes use the exact same application code and workspace packages — Docker Compose never runs
`apps/web`/`apps/api`/`apps/admin` itself, only infrastructure. A root `predev` script builds every
workspace package's `dist/` output once before `pnpm dev` starts the apps (kept as a plain npm
lifecycle script rather than a Turborepo `dependsOn` on the `dev` task itself — mixing a persistent
task with dependency-graph resolution in one `turbo run` proved unreliable on Windows), so the same
`pnpm dev` command works identically on a completely fresh clone regardless of which mode you chose
above.

- API: http://localhost:3001/api/v1, Swagger at http://localhost:3001/api/docs, health at
  http://localhost:3001/health
- Web (everyone): http://localhost:3000
- Staff workspace: http://localhost:3000/staff (the admin app on port 3002, passed through by the
  web app; set `ADMIN_INTERNAL_URL` if it runs elsewhere)
- MinIO console (Docker mode only): http://localhost:9001

### Lightweight dev workflow (recommended if you're only touching one app)

`pnpm dev` starts all 3 apps **plus** persistent watch-mode builds for all 5 shared packages
(`ui`/`shared`/`types`/`utils`/`auth-client`) — 8 concurrent processes even though a typical session
only needs one app and its actual dependencies. If you're only working on `apps/web` or
`apps/admin`, use the scoped variant instead:

```bash
pnpm dev:web      # API + Web only — no Admin, no package watchers
pnpm dev:admin    # API + Admin only — no Web, no package watchers
pnpm dev:api      # API only — no Web, no Admin, no package watchers
```

Each of these builds _only_ the workspace packages that app genuinely depends on (via Turborepo's
`--filter=<pkg>^...` — "this package's dependencies, not the package itself") once, then starts just
the app(s) you asked for — it does not require running `pnpm build` first, and works identically from
a completely fresh clone in both Docker and native infra modes, same as plain `pnpm dev`. Switch
which app you're running any time by stopping the command and starting a different one; the package
builds are cached by Turborepo, so switching is near-instant after the first run.

### Without turbo (Windows Smart App Control)

All the commands above go through Turborepo (`turbo.exe`). Windows 11's **Smart App Control** refuses
to run programs that aren't digitally signed, and `turbo.exe` isn't, so with it switched on they fail
with `spawn UNKNOWN` ("An Application Control policy has blocked this file"). Turbo is a developer tool
only; it isn't part of Examora and never runs for your users. Instead of turning that protection off:

```bash
pnpm dev:direct   # builds the shared packages once (in order), then starts API + Web + Admin
```

It uses pnpm alone, so nothing unsigned runs. Unlike `pnpm dev` it doesn't watch the shared packages:
after changing one under `packages/`, stop it and run it again. The other checks work the same way
without turbo:

```bash
pnpm -r --no-bail run typecheck
pnpm -r --no-bail run lint
pnpm -r --no-bail --workspace-concurrency=1 run test
pnpm --filter @examora/api run test:e2e
```

The git commit hook (`lint-staged`) doesn't use turbo, so committing works either way.

## Common Commands

```bash
pnpm build          # build all workspaces
pnpm lint            # lint all workspaces
pnpm typecheck       # typecheck all workspaces
pnpm test            # unit/integration tests
pnpm format          # format with Prettier
pnpm changeset       # record a changeset for a change
pnpm db:studio       # open Prisma Studio
pnpm db:seed:bulk    # add bulk test data (see "Bulk / volume test data")
pnpm db:seed:bulk:clean  # remove bulk test data
```

## Engineering Standards

All contributors (human or AI) must follow `documents/00_Master_Development_Guide_Examora_Platform_MDG-00.docx`
and the checklists in `docs/DEVELOPMENT_CHECKLIST.md`. Every feature requires backend, frontend,
database migration, tests, Swagger documentation, RBAC enforcement, and audit logging — see
MDG-00 §21 (Feature Workflow) and §19 (Definition of Done).
