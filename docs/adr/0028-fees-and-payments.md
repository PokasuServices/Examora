# ADR-0028: Fees & payments (licensing phase 5)

Status: Accepted
Date: 2026-11-29
Deciders: Engineering, product owner

## Context

Clients run coaching centres that collect fees in instalments, mostly in person (cash, UPI, card,
bank transfer, cheque), and hand out receipts. Each client records slightly different details
(admission form numbers, scholarships, who paid). The licence already listed a `fees` module as
planned (ADR-0025). The online store (ADR-0018) sells courses and doesn't fit instalments.

## Decisions

### 1. Who does what

| Permission       | Who                  | What                                                   |
| ---------------- | -------------------- | ------------------------------------------------------ |
| `fees:collect`   | coordinators, admins | apply fees, record payments, receipts, dues, reminders |
| `fees:configure` | admins               | fee plans, custom fields, settings, voiding receipts   |
| `fees:read:own`  | everyone (baseline)  | a student's own fees and receipts on the student site  |

Voiding is kept away from whoever takes the money, so the same person can't take cash and then
cancel its receipt. Custom fields and settings belong to the organisation: only head-office admins
change them. A centre-bound admin may add plans for their own centre. Every screen and endpoint
needs the `fees` licence module (`@LicensedModule("fees")`). The module is now `available`.

### 2. Tables and tenancy

- `fee_plans`: name, fee heads (`items`: label and amount) and an instalment template
  (label, amount, days after joining). Institute-shared: `institute_id` null means every centre.
- `student_fees`: one student's fee. The plan's heads are copied into it, along with a discount
  and reason, start date, batch, custom values and staff notes. It has status ACTIVE or CANCELLED.
  Institute-scoped (the student's centre).
- `fee_instalments`: the account's own dated schedule. Limited through its account
  (`INSTITUTE_VIA_MODELS`).
- `fee_payments`: amount, mode, reference, date, custom values, who recorded it, and void details.
  Institute-scoped. The receipt belongs to the centre that took the money.
- `fee_receipt_counters`: the last number per centre and financial year.
- `fee_custom_fields` and `fee_settings` (one row per client) are client-level.

**Amounts are whole rupees.** There is no GST yet.

### 3. Payments cover instalments in order

A payment isn't tied to an instalment. An account's paid total covers the instalments oldest
first, and each instalment's status (paid, part paid, upcoming, overdue) is worked out when read.
Voiding a receipt therefore puts the money back on the schedule with no bookkeeping. An account
is OVERDUE when part of an instalment past its date is unpaid, ON_TRACK when it owes but nothing is
late, and PAID_UP when nothing is left. Some rules always hold:

- A schedule must add up to exactly the fee after discount, in date order.
- A payment can't exceed the balance, and a fee can't be cut below what has been paid.

### 4. Receipt numbers

The format is `<CENTRE CODE>/<FY>/<0001>`, e.g. `PUNE-DG/26-27/0007`, using the Indian financial
year (April–March). A payment locks its centre's counter row for the year until it commits. That
gives payments at one centre a strict order: no duplicate numbers, and two clerks can't overpay
the same fee together. If a number is already taken because another centre once had the same
code, it is skipped. A voided receipt keeps its number and is shown as void.

### 5. Custom fields

Each field has a label and applies to the ACCOUNT or each PAYMENT. Its type is text, number, date,
choice or yes/no. It can be required, and can be printed on the receipt. Values are stored as JSON
under a stable key made from the label. The key and target never change. A field that is no longer
needed is "not asked" any more, but its stored values stay.

### 6. Reminders

- **Manual:** staff remind selected students from Dues or an account.
- **Automatic:** a BullMQ job scheduler runs at 09:00 India time, once for each active client that
  has the module. It reminds:
  - once, `remindDaysBefore` days (default 3) before an instalment is due;
  - again every `overdueEveryDays` (default 7) while it is overdue.

`fee_instalments.last_reminded_at` stops a second reminder within a day. Reminders go in-app and
by email (category `fees`). Payment and void notices are transactional.

### 7. Screens

- **Staff workspace (Fees):**
  - Overview: today, this month, overdue, still to collect, by mode, and by centre for head office.
  - Student fees: a list by standing.
  - Apply a fee: pick the student and plan, then adjust the heads, discount, schedule and fields.
  - Account: take a payment, change the fee, remind, void, cancel or reopen.
  - Receipt: printable, A5.
  - Dues: overdue and due soon, with bulk reminders.
  - Collection report: a date range and mode, totals by mode, and a CSV download.
  - Fee plans and Fee settings.
- **Coordinator's Today:** a fees strip.
- **Student site:** Fees (progress, instalments, receipts) and printable receipts.

### 8. Moving centres

When head office moves a student (or their batch) to another centre, the student's open fee
accounts move too, so the new centre collects the rest. Receipts already issued stay with the
centre that issued them.

## Consequences

- New money tables must be institute-scoped, or limited through one, like the rest.
- Not done:
  - online payment of fees: the store's Razorpay gateway could be reused, with a webhook that
    records a `ONLINE` payment;
  - GST and tax invoices;
  - refunds beyond voiding;
  - late fees;
  - parents paying or viewing (phase 7);
  - SMS/WhatsApp reminders: they need a provider, and the channels exist but are off by default.
- Overview and dues are worked out in memory per centre. That is fine for thousands of accounts,
  but would want summary tables beyond that.
