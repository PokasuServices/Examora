# ADR-0024: Multi-tenant clients and institutes (licensing phase 1)

Status: Accepted
Date: 2026-11-28
Deciders: Engineering, product owner

## Context

Examora is licensed to companies, firms and institutes ("clients"). A client often runs several
franchisees or branches ("institutes"). Until now the platform was single-tenant: one admin, one
set of courses, students and question bank. Licensing needs every client's data kept apart on one
shared installation, and each franchisee's students and batches kept apart within a client.

The decision was one shared platform (multi-tenant) rather than one copy per client, so all
clients get updates at once and the owner can run many clients cheaply.

## Decisions

### 1. Hierarchy

`Examora (platform owner) → Client (licence holder) → Institute (franchisee / branch) → batches`.
`clients` and `institutes` are new shared tables. Every client has a head office (`is_main`).

### 2. A `client_id` on every client-owned table, enforced in one place

111 tables carry `client_id`. Only `clients`, `institutes`, `roles`, `permissions`,
`role_permissions`, `oauth_accounts`, `refresh_tokens` and `verification_tokens` are shared
(`GLOBAL_MODELS` in `@examora/tenancy`). A test (`tenancy.integration.spec.ts`) fails if a new
model is neither tagged nor listed as shared.

Isolation is not left to each of the ~1,300 queries. `@examora/tenancy` provides an
AsyncLocalStorage context and a Prisma Client extension; `PrismaService` returns the extended
client, so every query:

- is filtered to the current client (top-level `where`, including `findUnique`, `update`,
  `delete`, `count`, `groupBy`, `aggregate`, `*Many`);
- tags created rows — and nested creates, `createMany`, `connectOrCreate` and `upsert` under them —
  with the current client (an attempt to pass another client's id is overwritten, and updates can
  never change `client_id`);
- fails closed: with no context the query throws (`TenantContextMissingError`).

`client_id` is a plain scalar (no Prisma relation) so it can be set in both checked and unchecked
Prisma inputs. Its database default is `current_setting('app.client_id')::uuid`, which is never
set, so a row written outside the extension without a client id is rejected by Postgres.

Interactive and batch `$transaction`s are covered (verified). Raw SQL is not; the only raw query is
the health check.

### 3. Institutes inside a client

`users.institute_id` (nullable: client-wide staff have none) and `cohorts.institute_id`
(required). Batches are additionally filtered to the caller's institute when one is bound
(`INSTITUTE_SCOPED_MODELS`). Mentors were already limited to their own batches and, through them,
to their students. Institute-level admins and coordinators (phases 3–4) will build on the same
context.

### 4. Request context

- `TenantContextMiddleware` opens the context for every request: the client named in
  `X-Examora-Client` (a slug), else `DEFAULT_CLIENT_SLUG` (default `demo`). An unknown slug is 404.
- Access tokens carry `cid` (client) and `iid` (institute). `JwtStrategy` re-points the context at
  the signed-in person's client before any handler runs. Public routes still honour a valid token.
  Tokens from before this change have no `cid` and get 401, so clients refresh once.
- Emails stay unique across the platform. Sign-in, refresh, password reset and email verification
  find the account across clients (`runAsSystem`) and then bind the request to its client.
  Self-registration joins the requested client's head office.
- Background jobs (BullMQ) carry no request: each processor looks up the record it is about and
  runs as that record's client (`runAsOwnerOf`). The payment webhook does the same with the
  order.

### 5. Platform owner

New role `PLATFORM_OWNER`, with no client. In the owner's context, client tables are closed
(`TenantAccessError`, answered as 403), except the few that allow a null client for the owner's own
account rows: `users`, `user_roles`, `audit_logs`, `notifications`, `notification_deliveries`,
`notification_preferences`, `web_push_subscriptions`. `GET /platform/clients` lists clients and
institutes with head counts only — never student records. Plans, seats and modules are phase 2.

### 6. Per-client business keys

Slugs and codes that were unique across the platform are now unique per client: categories,
courses, quizzes, assignments, forum categories, CMS pages, colleges, webinars, coupons,
notification templates, daily quizzes and recommendation flags. Invoice numbers stay unique across
the platform.

## Migration

`20261128120000_tenancy_clients_institutes` creates the demo client ("Examora Demo Academy",
`demo`) and its head office with fixed ids, moves every existing row into them, then switches the
column default to the request setting. Students and mentors join the head office; admins stay
client-wide. `20261128130000_platform_owner_rows` lets the owner's own rows have no client.

## Consequences

- New tables must have `clientId` (or be listed in `GLOBAL_MODELS`); the coverage test enforces it.
- Code that runs outside a request must choose a context (`runWithTenant`, `runAsSystem`), or it
  fails. `runAsSystem` should stay rare and small.
- Tests set a fallback context of the demo client (`test/support/tenant-fallback.setup.ts`) for
  fixtures written directly through Prisma.
- `findUnique` with the extra client filter can't use Prisma's batched `findUnique` path; no
  measurable effect in local runs.
- Not yet done: client suspension and licence limits (phase 2), the web app sending
  `X-Examora-Client` per client domain (phase 3, with branding), moving a batch or person between
  institutes (phase 3).
