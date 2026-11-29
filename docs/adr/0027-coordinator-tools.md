# ADR-0027: Coordinator tools (licensing phase 4)

Status: Accepted
Date: 2026-11-29
Deciders: Engineering, product owner

## Context

The COORDINATOR role (added with the sample institute) runs a centre day to day, but until now it
could only open batch pages. Attendance and batch notices sat behind the mentor workspace
permission, and admissions, leave and centre-wide notices didn't exist.

## Decisions

### 1. Who does what

| Permission            | Who                                  | What                                  |
| --------------------- | ------------------------------------ | ------------------------------------- |
| `batches:manage`      | coordinators, admins                 | Today, timetable, attendance overview |
| `admissions:manage`   | coordinators, admins                 | enquiries and admitting students      |
| `leave:review`        | coordinators, admins                 | deciding leave                        |
| `leave:request`       | everyone with an account at a client | asking for leave                      |
| `notification:manage` | coordinators, admins                 | centre notices                        |

Attendance marking, extra classes and batch notices moved from the mentor-only controller to
`BatchDeskController` (same `/mentor-desk/...` paths), which asks for `batches:read`. Mentors keep
their own-batches limit (`@Scoped`); coordinators see their centre.

### 2. Everything belongs to one centre

`admission_enquiries` and `leave_requests` carry `institute_id` and are institute-scoped.
`centre_notices` are institute-shared (a head-office notice to every centre has none).

Tables that belong to a centre through their batch, with no column of their own (classes,
attendance marks, batch members and mentors, quiz batch assignments, batch notices), are now
limited through the batch: the tenancy extension's new `instituteVia` option
(`INSTITUTE_VIA_MODELS`) adds e.g. `{ session: { cohort: { instituteId } } }` for anyone bound to
a centre. Before this, a coordinator or centre admin could read another centre's classes and marks
through those tables (mentors were already limited to their batches).

### 3. Admissions

An enquiry has a source (website, walk-in, phone, referral, social, other), a stage (new →
contacted → visited/counselled → admitted, or not joining), a follow-up date and a person handling
it.

- The website's **Enquire** page (`/enquire`) posts to `POST /public/enquiries` (5 a minute per
  visitor). The client is found as for any signed-out request (ADR-0026), and the visitor picks the
  nearest centre. That centre's coordinators and admins get a notification.
- **Admit** creates the student account in the enquiry's centre, seat-checked as usual. The
  account is active straight away, with a password the coordinator hands over. Admit can also add
  the student to one of that centre's batches. An existing student account at the same client is
  linked instead.

### 4. Timetable

`GET /centre/timetable` shows a week of classes across the centre's batches. It creates the
classes the batches' weekly timetables call for, as the attendance sheet already did. A class can
be cancelled or restored (its students are notified), given a topic, or given a **cover mentor**
(`class_sessions.cover_mentor_id`). The cover mentor gets a temporary COVER place on the batch
until that day, so the class appears in their workspace, and is told. Extra classes reuse the
attendance service.

### 5. Attendance overview

Over the last 30 days: each batch's rate (present or late out of all marks, excused not counted),
students under 75 % or absent from their last three classes or more, and past classes from the last
two weeks with no marks.

### 6. Leave

Students ask from the student site (`/leave`), staff from the staff workspace (My leave). Each
request names a type, a date range (at most 60 days, starting at most two weeks ago) and a reason,
and can't overlap a pending or approved request. The request shows how many classes it would
miss, from the person's batches' weekly timetables. The centre's coordinators are told.

Someone else must decide: nobody approves their own leave. Approving turns existing "absent" marks
in those days into "excused", and the attendance sheet records "absent" on an approved-leave day as
"excused" from then on. The applicant is notified either way.

### 7. Centre notices

To a whole centre (head-office admins can pick a centre or every centre), some batches, or chosen
people. Mentors and staff are included on request. Notices go out as notifications (category
`centre`, in-app, and email if chosen) and are kept for the history list. At most 2,000
recipients.

### 8. Coordinator home

Coordinators land on **Today**: the centre's classes today, new enquiries and follow-ups due,
leave to decide, attendance concerns and unmarked classes.

## Consequences

- New tables that belong to a batch need an `INSTITUTE_VIA_MODELS` entry, or a centre-bound
  coordinator will see other centres' rows.
- Notices are sent one notification at a time. That is fine for centres of hundreds, but would
  need batching for thousands.
- Not done: fee reminders (phase 5), parent–teacher meetings (phase 6), parents applying for leave
  for their child (phase 7).
