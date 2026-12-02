# ADR-0038: One address and one sign-in for everyone (version 1.1)

Status: Accepted
Date: 2026-12-01
Deciders: Engineering, product owner

## Context

Until 1.1, Examora ran as two websites on two addresses:

- the student site (`apps/web`, port 3000) for students and parents;
- the staff workspace (`apps/admin`, port 3002) for mentors, coordinators, administrators and the
  Examora owner.

Each kept its own sign-in: one session cookie per app. That was so a staff sign-in on one port
didn't also become the session of the other (ports on one host share cookies).

It confused people:

- **Two addresses:** staff were sent from one address to another after signing in.
- **"My profile" didn't open:** in the staff workspace it pointed to the student site, where staff
  were either signed out, or (mentors) bounced straight back to the staff workspace.
- **Second sign-ins:** some admin screens (users, content, CMS, reports) live on the student site.
  The login page signed administrators in twice to make those links work.

The owner asked for one address for all users.

## Decisions

### 1. The staff workspace lives under `/staff`

- **The staff app:** `apps/admin` has `basePath: "/staff"`, overridable with
  `NEXT_PUBLIC_ADMIN_BASE_PATH`. It still runs as its own Next.js server on port 3002.
- **The pass-through:** the student site passes `/staff` and `/staff/*` on to it (Next.js
  rewrites, sometimes called "multi-zones"), using `ADMIN_INTERNAL_URL`. That defaults to
  `http://localhost:3002`; in Docker it is `http://admin:3002`. It is fixed at build time.
- **Result:** everyone uses one address. Locally that's `http://localhost:3000`, and staff pages
  are `http://localhost:3000/staff/...`.
- **Direct access:** port 3002 still answers (`http://localhost:3002/staff/...`), for example for
  the Examora owner, but nobody needs it.
- **Configuration:** `NEXT_PUBLIC_ADMIN_ORIGIN` (links from the site into the workspace) is now
  `http://localhost:3000/staff`.
- **Dev timeout:** in dev, the proxy timeout is raised to 180 s, because the first visit to a staff
  page compiles it.

Inside the staff app, `next/link` and the router add `/staff` by themselves. A plain `<a href="/…">`
or `<img src="/…">` to the app's own pages or files must add it; `BASE_PATH` in `lib/base-path.ts`
holds it. The one image and the one plain link that needed it were fixed.

### 2. One session cookie

- **The cookie:** the API sets a single refresh cookie (`REFRESH_COOKIE_NAME`) whichever app
  signs in. It no longer appends `_web` / `_admin` from `X-Examora-App`.
- **The header:** the apps still send `X-Examora-App`, but the API no longer uses it.
- **Signing in:** one sign-in on the login page covers both: choose who you are, sign in, and
  staff are taken to `/staff`. The double sign-in for administrators is gone.
- **Signing out:** signing out anywhere signs out everywhere.
- **After the upgrade:** existing sessions (the old cookie names) are no longer read, so everyone
  signs in once more.

### 3. Staff have their own account page

`/staff/account` (**My account** in the user menu) is open to every staff member. It has:

- **Details:** name and phone (`PUT /users/me`); email is shown but not changed here;
- **Password:** change it (`POST /auth/change-password`), which signs out other devices;
- **Signed-in devices:** sign any of them out (`/auth/sessions`).

Mentors keep **My workload** (`/staff/profile`) as well. No menu item sends staff to the student
site any more, apart from Support (the FAQ).

### 4. Found while testing, and fixed

- **Signed out on page load (in development):** React runs start-up effects twice in development,
  so a page sent two `/auth/refresh` calls with the same cookie. The second found its token
  already swapped, failed, and the page showed the person as signed out. This was behind
  "sometimes I'm signed out after a reload" and "My profile doesn't open".
  - `auth-client` now shares one refresh per page. It covers the page-load restore and any retry
    after a 401 that happens at the same time.
- **"Mentor analytics" for administrators:** it is a mentor's view of their own students, so it
  failed for anyone without a mentor profile.
  - The menu now hides it from people who manage mentors; they have **Mentor performance**.
  - Opened directly, the page explains this instead of showing an error.

## Consequences

- **One person per browser:** a second person needs another browser or a private window. Before,
  ports could hold two sessions.
- **Deployment:** only the web server needs to be public. The admin server can stay internal.
  `apps/web` needs `ADMIN_INTERNAL_URL` at build time, and `apps/admin` is built with its base
  path.
- **Speed:** opening a staff page through the site adds one local hop. In dev, a page's first
  compile is slow.
- **Module guard:** the "not part of your plan" check uses the menu's paths, which are unchanged
  (the base path is added by Next.js).
