# ADR-0036: Home dashboards with "Needs your attention" (version 1.1)

Status: Accepted
Date: 2026-11-30
Deciders: Engineering, product owner

## Context

Version 1.0 has every module, but each person's home page was different and mostly words. Two
examples:

- **Institute admin:** the home page was a grid of links.
- **Mentor:** the Today page had counts.

Nothing put "what needs me today" in one place, across modules. The owner asked for:

- home pages that make important things stand out, with colour, icons and small graphics;
- compact cards that don't scroll;
- each card opening the page where the thing is dealt with;
- only modules the client is licensed for.

A clickable mockup was agreed first. This is the first piece of work for 1.1. Version 1.0 stays
frozen at tag `v1.0.0`.

## Decisions

### 1. One attention API, counts only

**`GET /me/attention`** returns the signed-in person's items, most urgent first:

- each item has a key, a tone, a count or an amount, a label, a detail, a link and an action word;
- it is open to anyone signed in;
- what comes back depends on their permissions **and** their client's licensed modules (e.g. no
  fee card without the `fees` module);
- items with a zero count are left out.

Each count uses **the same rule as the page it links to**, so the number on the card matches the
list behind it. For example, unmarked classes are classes in the last 14 days with no marks, as on
the centre's attendance page.

| Who     | Items (permission · module)                                                                                  |
| ------- | ------------------------------------------------------------------------------------------------------------ |
| Staff   | fees overdue and due this week (`fees:collect` · fees)                                                       |
|         | classes without attendance (`batches:manage`)                                                                |
|         | leave requests (`leave:review`)                                                                              |
|         | new enquiries (`admissions:manage`)                                                                          |
|         | family messages where the parent wrote last (`family:reply` · parents); mentors see only their own students' |
|         | deletion requests (`deletion:review`)                                                                        |
|         | reported posts (`community:moderate` · community)                                                            |
|         | parent meetings today (`ptm:host` · ptm)                                                                     |
|         | licence ending within 30 days, or a centre 90% full (`organisation:manage`)                                  |
| Student | today's quiz until played, with the streak it keeps                                                          |
|         | assignments due within 3 days and not handed in (assignments)                                                |
|         | fee overdue or due within a week (fees)                                                                      |
|         | parent–teacher meetings this week (ptm)                                                                      |

**Already in each role's own home view, so not repeated by the API:**

- **Mentors:** reviews, doubts, their own unmarked classes, returned items and students at risk
  come from the Today view (`/mentor-desk/today`).
- **Parents:** per-child alerts come from the parent home (`/parent`).
- **Examora owner:** licences ending, blocked clients and clients nearly full come from the client
  list.

The page merges those with the API's items.

### 2. Colour has one meaning everywhere

| Tone     | Colour | Meaning             |
| -------- | ------ | ------------------- |
| URGENT   | red    | overdue or not done |
| WAITING  | amber  | waiting on you      |
| UPCOMING | blue   | coming up           |
| DONE     | green  | all good            |

- These colours are the same for every client.
- The client's brand colour (ADR-0026) is used only for the welcome band, rings, bars and links,
  never for status.
- A status is never shown by colour alone: there is always an icon and a word ("Urgent",
  "Waiting on you").
- Urgent cards have a small pulsing dot, which is turned off for people who ask for reduced motion.

### 3. A shared dashboard kit in `@examora/ui`

Both apps use the same pieces:

- `HomeBand`: the brand-coloured welcome band with quick actions;
- `AttentionStrip` and `AttentionCard`: at most 4 cards, the rest as "Also waiting" chips, or one
  green "All clear" line;
- `DashPanel`;
- graphics: `Ring`, `Sparkline`, `MiniBars`, `UsageBar`, `SplitBar`, `DateTile`, `TimelineRow`.

Links go through `DashboardLinkProvider`, so each app passes in `next/link`. Its React context is
created on first use, not when the package loads, because website server components import
`@examora/ui` too.

### 4. Where it shows

| Person          | Page                  | What's added                                                                                                         |
| --------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Institute admin | `/dashboard`          | band and attention; charts for fees, attendance, admissions and licence; today's classes timeline; "All tools" below |
| Coordinator     | `/centre`             | band and attention, including attendance concerns; the same charts; timeline                                         |
| Mentor          | `/today`              | band and attention; the rest of the page as before                                                                   |
| Examora owner   | `/platform/clients`   | band in Examora's colours; attention                                                                                 |
| Student         | `/learn` (their home) | band with streak and quiz points; "Today's focus"; the old `/dashboard` gets the same                                |
| Parent          | `/parent`             | band and per-child attention; attendance ring on each child's card                                                   |

On the website, Today's focus shows only for students. A staff member opening the website would
get links into the staff app.

## Consequences

- One request per home page for the attention items (about 0.2 s with the sample data). The charts
  reuse existing endpoints.
- A new count must be added in two places that are kept in step:
  - the API (`HomeService`);
  - the icon map in each app (`components/home/attention.tsx`).
- `home.integration.spec.ts` covers:
  - the admin's items and their order;
  - module gating;
  - mentor scoping;
  - the student's items;
  - parents getting nothing from the API.
- Still to come in 1.1: theme settings for the brand colour (custom colour, logo upload) and a
  responsive pass over every page.
