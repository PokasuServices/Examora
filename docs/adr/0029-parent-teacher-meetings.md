# ADR-0029: Parent–teacher meetings (licensing phase 6)

Status: Accepted
Date: 2026-11-29
Deciders: Engineering, product owner

## Context

Centres hold PTM days. Families meet each of their child's mentors for a few minutes, in
person or online. Coordinators need to plan the day, fill it and chase families who haven't
booked. Mentors need to know who is coming and record what was agreed. The licence listed a
`ptm` module as planned (ADR-0025). Parents don't have logins until phase 7, so the student books
for their family, or the coordinator books when a parent phones.

## Decisions

### 1. Who does what

| Permission   | Who                           | What                                                   |
| ------------ | ----------------------------- | ------------------------------------------------------ |
| `ptm:manage` | coordinators, admins          | PTM days, batches, hosts, slots, booking for families  |
| `ptm:host`   | mentors, coordinators, admins | their own meetings, who came, notes                    |
| `ptm:book`   | everyone (baseline)           | a student booking for their family on the student site |

Every endpoint needs the `ptm` licence module. The module is now `available`.

### 2. Tables

- `ptm_events`: a PTM day at a centre. It has its hours and slot length (5–60 minutes), whether it
  is at the centre (with a place) or online (with a link), and when booking closes (default: when
  it starts). Its status is DRAFT, PUBLISHED or CANCELLED. Institute-scoped.
- `ptm_event_cohorts` and `ptm_event_hosts`: the batches invited, and who meets parents (each with
  a room).
- `ptm_slots`: one host's time slot. It is free, blocked or booked. A booking records the student,
  who booked it, who is coming and what they want to talk about. After the meeting the host adds
  the outcome (ATTENDED or NO_SHOW), notes, and whether the notes are shared.

The three child tables are limited through their event (`INSTITUTE_VIA_MODELS`). Slots are real
rows, created when the event is saved, so a booking is a single conditional update: the slot
`WHERE` it is still free and not blocked. Two families can't take the same time. A unique index
on (event, host, student) gives one booking per host per event. A student can't hold two
bookings at overlapping times.

### 3. Rules

- Hosts are mentors, coordinators or admins of the centre, or client-wide staff. Batches must
  belong to the centre.
- **Draft:** nobody but staff sees it.
- **Publishing** invites every active member of the invited batches (in-app and email) and tells
  the hosts.
- **Students** book while booking is open. **Staff** can book until the slot ends, and in a draft.
- **Changes once families have booked:**
  - the day, hours and slot length can't change;
  - a host with bookings can't be taken off;
  - new hosts get their slots straight away;
  - a booked slot can't be blocked.
- **Cancelling** a published PTM needs a reason, and tells everyone booked and every host.
- **Outcomes and notes** can be recorded once the slot has started, by the host (or a coordinator
  or admin). Shared notes appear on the student's page; the others stay with staff.

### 4. Reminders

- **Manual:** "Remind N not booked" nudges invited families with no booking.
- **Automatic:** a BullMQ job scheduler runs at 18:00 India time, once for each client with the
  module. It reminds families and hosts booked for tomorrow, once per event
  (`ptm_events.reminded_at`).

### 5. Screens

- **Staff workspace:**
  - **Centre → Parent meetings**: a list of PTM days, each showing how many families have booked.
  - **New PTM**: the day and hours, batches and hosts, with slot counts.
  - **An event**: each host's slots. Staff can book for a family, block or free a time, or cancel
    a booking. They can also publish, remind the families who haven't booked, change the event,
    or cancel it.
  - **My parent meetings**: for mentors, coordinators and admins. Each family booked shows who is
    coming, what they want to talk about and the parent's phone number, plus the student's
    attendance over the last 30 days. Afterwards the host marks whether the family came and
    writes notes.
- **Student site:** Parent meetings. Upcoming PTMs list the hosts (their own mentors first) with
  free times. Choosing a time books it, with who is coming (pre-filled with the guardian's name)
  and what to talk about. Bookings can be cancelled while booking is open. Earlier meetings show
  the shared notes.

## Consequences

- Phase 7 (parents) can attach bookings to a parent account. Bookings already record who booked
  them, which is the hook for that.
- Not done:
  - per-host online links;
  - waiting lists;
  - families booking several hosts back to back automatically;
  - SMS or WhatsApp reminders (the channels exist, but there's no provider);
  - writing the meeting into the existing PTM progress report (mentor desk). That stays a separate,
    longer report.
