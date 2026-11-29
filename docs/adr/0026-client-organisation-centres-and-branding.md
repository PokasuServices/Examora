# ADR-0026: Client organisation, centres and branding (licensing phase 3)

Status: Accepted
Date: 2026-11-29
Deciders: Engineering, product owner

## Context

After phases 1–2 (ADR-0024, ADR-0025) the Examora owner could set up clients, plans and limits,
but a client could not run itself: only the owner could add franchisees, nobody could move a
student or a batch from one centre to another, every admin saw every centre, and the apps and
website always showed Examora's brand.

## Decisions

### 1. Head-office admin vs centre admin

There is no new role. An `ADMINISTRATOR` with no institute is a **head-office admin** and runs the
whole client. An `ADMINISTRATOR` bound to an institute is a **centre admin** and runs that centre.
The new permission `organisation:manage` (part of the client admin set) opens the organisation
screens. `OrganisationService` refuses it to anyone bound to a centre, and the "Organisation" menu
group is hidden for them (`clientWideOnly`).

### 2. People are limited to their centre

`User` joins the institute-limited tables as a **shared** table (`INSTITUTE_SHARED_MODELS`).
Someone bound to a centre sees that centre's people plus those with no institute (head-office
admins and other client-wide staff), and nobody from other centres. Batches were already limited
to the centre (`INSTITUTE_SCOPED_MODELS`). The filter is added with `AND`, so the caller's own
filters and unique `where` keys are untouched. Head-office admins, sign-in (system mode) and jobs
are not affected.

This applies to students, mentors, coordinators and centre admins alike. Content (courses,
quizzes, question bank, CMS) stays shared across the client: the head office's content is for
every centre.

New people created by someone bound to a centre join that centre; others join the head office
unless a centre is given (e.g. a batch import joins the batch's centre).

### 3. Organisation (`/admin/organisation`)

For head-office admins:

- **licence and usage**: plan, dates, modules, and staff and students against the limits for each
  centre (read-only; changes go through Examora);
- **centres**: add (within the licence limit), rename, close and reopen. The head office can't be
  closed;
- **centre detail**: people and batches, with a search;
- **move a person** to another centre (or, for admins, to "all centres"). They need a free seat
  there and leave the old centre's batches, since those aren't visible from the new one;
- **move a batch**, optionally with its students (seat-checked as a group). Mentors from another
  centre come off it;
- **add centre staff**: centre admin, coordinator or mentor, with a staff seat check;
- **branding** (below).

Every change is written to the audit log.

### 4. Branding

`clients.short_name`, `brand_color` (a preset key from `BRAND_COLORS`), `logo_url`. Presets are
Tailwind palettes, so every shade exists and stays legible. Tailwind's `primary-*` colours now read
`--brand-<shade>` CSS variables (default: Examora indigo, in `globals.css`), and the apps set them
at runtime from the client's preset. The colour changes with no rebuild.

The signed-in person's client brand (logo or initials, and name) sits at the top of the sidebar and
in the mobile header. "Powered by Examora" sits at the foot of the sidebar, the website footer and
the sign-in panel. The Examora owner and signed-out admin pages keep Examora's brand.

### 5. A client's own website

- `clients.domain` (unique, host only). The tenant middleware resolves a signed-out request as:
  `X-Examora-Client` header → the client whose domain the request's `Origin` / `Referer` is from →
  `DEFAULT_CLIENT_SLUG`.
- CORS allows the configured origins plus any client's domain (looked up, cached 30 seconds), so a
  new client domain needs no redeploy.
- Until a client has its own address, a link `https://<site>/?client=<code>` makes the browser
  remember that client (`?client=` with nothing after it forgets it). The web app sends it as
  `X-Examora-Client` on every request, so a sign-up from that link joins that client.
- `GET /public/branding` gives the website the client's name, short name, colour and logo for
  signed-out visitors.

### 6. Licence ending

A client's admins see a notice in the staff workspace from 30 days before the licence ends. The
owner console already flags clients ending within 30 days.

### 7. Pages of unlicensed modules

A page that belongs to a module the client's plan lacks (worked out from the menu definitions)
shows "<module> isn't part of your plan" instead of failing request by request.

## Consequences

- Code that, from a centre-bound context, must reach someone in another centre has to run as the
  head office or in system mode. One known case: a student opening the community profile of a
  student at another centre gets "not found".
- Admin analytics dashboards count people per centre for a centre admin, while other figures
  (orders, attempts) are still client-wide. Per-centre analytics are not done.
- Not done: email warnings before a licence ends, deleting a client, per-centre analytics.
