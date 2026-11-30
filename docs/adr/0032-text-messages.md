# ADR-0032: SMS and WhatsApp alerts (licensing phase 9)

Status: Accepted
Date: 2026-11-30
Deciders: Engineering, product owner

## Context

Parents act on alerts about absences, overdue fees, meetings and leave (ADR-0030), but those reach
them only in the app and by email. Many parents never open either; nearly all read texts.

The notification system (ADR-0019) could already send SMS and WhatsApp through Twilio, with retries,
a WhatsApp-to-SMS fallback, per-person opt-outs and quiet hours. Nothing turned it on, and texts
cost money per message, so a client needs both control and a cap.

## Decisions

### 1. Sold as a module with a monthly allowance

- New licence module `messaging` ("SMS & WhatsApp").
- New limit: **texts a month** for the whole client, on the plan, with a per-client override like
  the other limits. Null means no limit.
- Enterprise includes the module with 5,000 texts a month. Growth has an allowance of 1,000 for when
  the module is added on.
- Texts go out through Examora's provider account (Twilio, server environment), so the allowance is
  what Examora bills against.
- Without provider keys every text is written to the API log instead of being sent. The settings
  page says so.

### 2. Head office chooses what goes by text

**Organisation → Text messages** (head-office admins):

- **Send by:** SMS, or WhatsApp (which falls back to SMS when a number has no WhatsApp).
- **What goes by text,** per audience (parents, students), from a fixed list of topics:

  | Topic                    | Events                                         | Parents | Students |
  | ------------------------ | ---------------------------------------------- | ------- | -------- |
  | Absent from class        | `attendance.absent`                            | yes     | no       |
  | Fee due and overdue      | `fees.due_soon`, `fees.overdue`                | yes     | yes      |
  | Fee received / cancelled | `fees.payment_received`, `fees.payment_voided` | yes     | yes      |
  | Parent–teacher meetings  | `ptm.invited` … `ptm.notes_shared`             | yes     | yes      |
  | Leave decision           | `leave.approved`, `leave.rejected`             | yes     | yes      |
  | Centre notices           | `centre.notice`                                | yes     | yes      |

- Settings live in `messaging_settings`, one row per client. Topics an audience can't have are
  dropped on save.
- Staff never get texts from this feature.

### 3. One decision point

`TextMessagePolicy.decide()` runs inside `NotificationsService.enqueue()` for every notification, so
no feature has to change to gain texts.

1. It finds the event's topic.
2. It checks the licence. The licence service is resolved lazily through `ModuleRef`, because the
   global notification module can't import the tenancy module.
3. It works out the audience: a copy for a parent carries `data.childId`; otherwise someone with the
   STUDENT role is a student.
4. It adds an SMS or WhatsApp delivery only if:
   - the topic is on for that audience;
   - the person has a mobile number;
   - the month's allowance isn't used up.

The usual per-person rules then apply: opt-outs, muted categories and quiet hours, which
transactional alerts such as receipts bypass.

A text that can't go out is recorded as `SUPPRESSED`, with the reason `no_mobile_number` or
`monthly_limit_reached`, so staff can see who missed it. Suppressed texts don't count towards the
allowance. The month runs in India time.

### 4. What a text looks like

- It starts with the client's short name, then the notification title and body, e.g. "VDS: Kavya:
  Fee overdue. ₹15,000 of NID 2027 is overdue (since 12 Nov)…".
- It is capped at 300 characters. Templates (ADR-0019), where a client has them, still win.
- Numbers are converted to E.164; ten digits, or eleven starting with 0, are Indian mobiles.

### 5. What staff see

The settings page shows:

- the month's texts against the allowance;
- failed and skipped texts;
- how many parents and students have no mobile number;
- the last 100 texts, with who they went to and why any weren't sent.

## Consequences

- New alert types reach phones by adding their event type to a topic in `MESSAGE_TOPICS`.
- **India's DLT rules:** commercial SMS must use a registered sender ID and templates. Before going
  live in India, register them with the provider; WhatsApp business-initiated messages need
  approved templates too. That is set up on the provider's side.
- Not done:
  - per-client provider accounts;
  - delivery receipts from the provider;
  - two-way replies;
  - texts to staff.
