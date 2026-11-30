# ADR-0030: Parents (licensing phase 7)

Status: Accepted
Date: 2026-11-29
Deciders: Engineering, product owner

## Context

Parents pay the fees and come to parent–teacher meetings, but until now they had no login. The
student booked their PTM slots (phase 6), and only the student saw fees, receipts and absences.
The licence listed a `parents` module (ADR-0025). A `GUARDIAN` role existed but wasn't linked to
any child. It also carried the student baseline (courses, quizzes, community, store).

## Decisions

### 1. Accounts and links

- A parent is a user with the `GUARDIAN` role. **A parent takes no licence seat.**
- `guardian_links` (guardian, student, relation: mother, father, guardian or other) links a parent
  to each child. One parent can have several children, and a child can have several parents. It
  is a client-level table: every read is filtered by the caller's own links (parents) or by the
  student's centre (staff).
- **Which centre a parent belongs to:**
  - Their children's centre, when all their children study at one centre.
  - Client-wide (no centre), when the children study at different centres.

  This lets the tenancy layer return each child's centre-scoped records (classes, fees, meetings).
  It is recomputed when a link changes, and when head office moves a student or a batch.

- Coordinators and admins create parent logins under **Centre → Parents**. A new login is active
  straight away, with a starting password the coordinator hands over. An email that already
  belongs to a parent at the same client is linked instead: a second child of the same family. A
  student's or staff member's email is refused, as is one used at another client.

### 2. Permissions

| Permission       | Who                  | What                                                     |
| ---------------- | -------------------- | -------------------------------------------------------- |
| `parent:access`  | parents (GUARDIAN)   | their children: attendance, tests, fees, meetings, leave |
| `parents:manage` | coordinators, admins | parent logins and links                                  |

`GUARDIAN_PERMISSION_CODES` replaces the baseline for parents: their own profile, sessions and
notifications, plus `parent:access`. A parent isn't a learner.

### 3. What a parent sees (student site)

Parents sign in on the website, choosing **Parent** on the login screen, and get their own
sidebar.

- **My children:** a card for each child, showing:
  - attendance over the last 30 days, and absences this week;
  - their latest test;
  - their fee position, if the client has the fees module;
  - their next booked meeting, or that one needs booking, if it has the PTM module.
- **A child's page:**
  - **Attendance & tests:** the last 30 days of classes, the last 10 results and the child's
    mentors.
  - **Fees:** instalments and printable receipts. Staff notes stay hidden.
  - **Meetings:** booking PTM slots. A booking records the parent as the person who booked it.
  - **Leave:** asking for leave for the child.

`leave_requests.requested_by_id` records the parent, and the coordinator sees "asked by …".

Every `/parent/children/:id/...` route first checks the child is linked to the caller. The routes
need the `parents` module, and fees and meetings also need their own modules.

### 4. Parents hear the important news

`GuardiansService.tell()` sends a child's parents a copy of a notification. The title starts with
the child's first name ("Kavya: Fee overdue"). It sends nothing unless the client has the
`parents` module. It is used for:

- **Attendance:** a new absence (not a re-save, and not approved leave).
- **Fees:**
  - payment received;
  - receipt cancelled;
  - due and overdue reminders, both manual and the daily job.
- **Meetings:**
  - invitations when a PTM opens;
  - reminders to book;
  - a time booked by the centre;
  - the evening-before reminder;
  - cancellation;
  - shared notes.
- **Leave:** approved or not.
- **Centre notices:** when the sender ticks "Also send to the students' parents".

## Consequences

- New student-facing features should ask whether parents need a copy, and use `tell()`.
- Not done:
  - parents signing themselves up, or claiming a child with a code;
  - online fee payment by parents (since added: ADR-0031);
  - messaging mentors directly;
  - SMS or WhatsApp reminders (they need a provider).
