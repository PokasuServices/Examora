# ADR-0025: Licence plans, limits and the owner console (licensing phase 2)

Status: Accepted
Date: 2026-11-28
Deciders: Engineering, product owner

## Context

ADR-0024 split Examora into clients (licence holders) and their institutes (franchisees). Clients
now need to buy something specific: plans priced on the number of institutes, staff per
institute, students per institute and the modules included. The Examora team needs one place to
onboard clients, change what they've bought, and switch them off when a licence lapses.

## Decisions

### 1. Plans, and a client's own overrides

`plans` (shared table): code, name, indicative monthly price, `max_institutes`,
`max_staff_per_institute`, `max_students_per_institute` (NULL = no limit), `modules` (keys) and
`is_active` (a retired plan stays on its clients but can't be picked for new ones).

A client has a `plan_id`, licence dates, its own limit overrides (NULL = take the plan's) and
`extra_modules` (add-ons). The **effective licence** is: each limit = override ?? plan; modules =
plan ∪ add-ons. `effectiveLicence()` in `apps/api/src/tenancy/licence.ts` is the one place this is
worked out. Changing a plan changes it for every client on it.

Three starter plans are created by the migration with fixed ids: Starter, Growth and Enterprise.
Existing clients were put on Enterprise so nothing they had was taken away.

Billing stays offline. The price is for the owner's reference only.

### 2. Modules

`LICENCE_MODULES` in `@examora/types` is the catalogue. Core features (courses, batches, quizzes,
sketch answers, mentoring, notifications, CMS, analytics dashboards) are in every plan. Add-ons:

| Key                      | Covers (API controllers)                                               |
| ------------------------ | ---------------------------------------------------------------------- |
| `practice`               | practice library, sketch workspace                                     |
| `assignments`            | all assignment controllers                                             |
| `community`              | all community controllers                                              |
| `colleges`               | colleges, webinars, enquiries                                          |
| `commerce`               | orders, payments, coupons, refunds, invoices (not the gateway webhook) |
| `reports`                | report builder and scheduled reports                                   |
| `fees`, `ptm`, `parents` | planned (phases 5–7): sellable now, nothing to use yet                 |

Controllers carry `@LicensedModule(key)`. `LicenceGuard`, a global guard registered after
`JwtAuthGuard`, refuses a route whose module the caller's client lacks: `403 MODULE_NOT_LICENSED`.

The signed-in user's `client.modules` lists the licensed add-ons. The admin and web menus hide
the rest (`module` / `withoutModule` on menu items), and the dashboards treat an unlicensed list as
empty. The menus are a convenience only; the guard is what enforces it.

### 3. Seats

- A **staff seat** is taken by ADMINISTRATOR, MENTOR or REVIEWER; a **student seat** by STUDENT.
  Guardians take none. An account takes a seat unless it is deleted or ARCHIVED, so archiving
  someone frees their seat.
- Seats are counted per institute. People with no institute (client-wide admins) count at the
  head office.
- Checked in `UsersService` (every account creation: self sign-up, OAuth, batch Excel import,
  approved mentor requests) and on role changes that start taking a new kind of seat. A batch
  import checks the whole sheet first, so it never stops halfway. A student added to a batch now
  joins that batch's institute, not the head office.
- An open institute uses one place in `max_institutes`. Closing a franchisee frees its place and
  keeps its people and data. The head office can't be closed.
- Lowering a limit never removes anyone. It only refuses further additions (`403 LICENCE_LIMIT`).

### 4. Suspension and expiry

A client can't be used when it is `SUSPENDED`, after `licence_ends_at`, or before
`licence_starts_at`. Enforcement:

- `AuthService.issueTokens` refuses to start or refresh a session (login, refresh, sign-up, OAuth).
- `LicenceGuard` refuses every other request from that client straight away, signed in or not.
  The codes are `LICENCE_SUSPENDED`, `LICENCE_EXPIRED` and `LICENCE_NOT_STARTED`. Sign-in routes,
  the health check and the payment webhook are `@SkipLicence()`.
- The shared auth client signs the person out when it sees one of those codes and keeps the
  message (`signedOutReason`), which both login pages show.

Nothing is deleted; reactivating brings the client back as it was. Licence dates are whole days in
India time (start of the first day to the end of the last).

The effective licence is cached for 30 seconds per API process and cleared on every owner change,
so in a single-process deployment a change applies at once. With several API processes, allow up
to 30 seconds.

### 5. Owner console

`/platform/*` (role PLATFORM_OWNER plus the new permission `platform:manage`, which no client role
holds — `CLIENT_ADMIN_PERMISSION_CODES` is every code except it):

- plans: list, create, edit, retire;
- clients: list with plan, licence state and head counts; create a client with its plan, dates,
  head office and first admin in one transaction; edit details and contact; change the licence
  (plan, dates, overrides, add-ons); suspend with a reason; reactivate;
- franchisees: add (within the limit), rename, close, reopen;
- client admins: add (password set by the owner; the account is active and verified).

Every change is written to the audit log with the owner as actor. The console shows head counts
only, never a client's students or content. The admin app shows it under "Examora" (Clients, Plans)
and the owner lands there after signing in.

## Consequences

- A new client-facing controller that belongs to an add-on must carry `@LicensedModule`, and its
  menu entries a `module`.
- A new path that creates accounts must go through `UsersService` (or call
  `LicenceService.assertSeat`), or it bypasses seat limits.
- Not yet done: the client admin's own view of their licence and usage (phase 3); warnings before
  a licence ends; deleting a client; per-client domains and branding (phase 3); licence invoicing.
