# ADR-0033: GST on fees (licensing phase 10)

Status: Accepted
Date: 2026-11-30
Deciders: Engineering, product owner

## Context

Coaching is a taxable service in India: 18% GST under SAC 999293 (commercial training and coaching).
A registered institute must issue a tax invoice for each payment. The invoice shows its GSTIN, the
taxable value and the tax, under a number that runs consecutively per financial year and is at most
16 characters.

Fee receipts (ADR-0028) had none of that. Their numbers, such as `PUNE-DG/26-27/0007`, are 18
characters long. Franchise centres often hold their own GST registrations.

## Decisions

### 1. Fees are quoted including GST

A fee of ₹56,000 is what the family pays. GST is carved out of each payment rather than added on
top, which matches how coaching fees are advertised. Plans, instalments, balances, reminders and
online payment are therefore unchanged.

For one payment, in paise:

1. **Share that carries GST.** Heads marked **No GST** (for example an exam form fee collected for
   the exam body) are left out pro rata. Any discount comes off the taxed heads first.
2. **Taxable value** = that share × 100 / (100 + rate). The rest of the share is tax.
3. **CGST and SGST** each get half of the tax, with any odd paisa going to SGST.

The parts always add back up to the amount paid.

### 2. Settings

- **Head office:** under **Fees → Fee settings → GST**:
  - GST on or off;
  - the rate (5, 12, 18 or 28%; 18% for coaching);
  - the SAC (999293);
  - the legal name printed on invoices (defaults to the organisation's name).
- **Each centre:**
  - its **GSTIN**. It must pass the GSTIN check-character test. Two centres in one state may share
    one.
  - its **invoice prefix**, up to 5 letters or digits. It defaults to the centre code's letters, and
    no two centres may share one.
- GST can't be turned on until at least one centre has a GSTIN.
- A centre without a GSTIN keeps issuing ordinary receipts: an unregistered centre charges no GST.

### 3. Each receipt keeps its own GST

`fee_payments.gst` (JSON) is written when the receipt is issued:

- the rate, SAC, GSTIN and legal name;
- the taxable value, CGST, SGST and the part without GST, in paise.

Changing settings later never changes an issued invoice. Receipts issued before GST was on stay as
they were.

Tax invoice numbers read `PDG/2627/00024`: the prefix, the financial year without its dash, and a
five-digit running number. That is at most 16 characters. They come from the same per-centre,
per-year counter as before, so the series stays consecutive.

The receipt layout is shared by staff, students and parents. It becomes a **Tax invoice**,
showing:

- the GSTIN;
- the taxable value with the SAC;
- CGST and SGST at half the rate each;
- any part without GST.

### 4. Report for returns

**Fees → GST report** (`fees:collect`, centre-limited for coordinators) shows a month's tax
invoices by GSTIN:

- the number of invoices;
- the amount received;
- the taxable value, CGST, SGST and the part without GST.

Cancelled (void) invoices are listed but not counted. An invoice-wise CSV supports GSTR-1 (B2C)
and GSTR-3B.

## Consequences

- Online payments (ADR-0031) become tax invoices by the same path, with nothing extra.
- Not done:
  - **IGST**, for students in another state on online-only batches. Classroom coaching is taxed
    where it is delivered, the centre's state.
  - **Credit notes:** a voided invoice is reported as cancelled instead.
  - **Fees quoted without GST,** with tax added on top.
  - **B2B invoices** with the payer's GSTIN, for employer-sponsored students.
  - **E-invoicing (IRN),** which applies only above the turnover threshold.
