# ADR-0031: Online fee payment (licensing phase 8)

Status: Accepted
Date: 2026-11-29
Deciders: Engineering, product owner

## Context

Fees (ADR-0028) could only be paid at the centre office, and staff typed in every payment.
Parents now have their own login (ADR-0030) and can see what is due, so the obvious next step is
letting them, and students, pay from there.

The store (ADR-0018) already takes payments through Razorpay, but on **the platform's** account:
course sales are Examora's money. Fees are the client's money. They must reach the client's own
bank account, and Examora must never hold them.

## Decisions

### 1. Each client uses its own Razorpay account

- Head office enters its Razorpay **key id**, **key secret** and **webhook secret** under
  **Fees → Fee settings → Online payment**. Fees go straight to that account.
- The secrets are encrypted in the database with AES-256-GCM (`SecretBoxService`). The key comes
  from `SECRETS_KEY`, which production must set. Elsewhere a key is derived from the JWT secret,
  so a fresh checkout works without extra setup.
- The secrets are never sent back: the settings page only says whether one is saved. A new key id
  needs its own secret. Audit entries record that a secret changed, never its value.
- On the live site, test keys (`rzp_test_…`) are refused, because they take pretend money and
  would hand out real receipts for nothing.
- The store's platform Razorpay keys (env) are untouched and unrelated.

### 2. Practice mode

The `TEST` provider runs the whole flow without a gateway: the payer picks **Pay** or **Make it
fail**. It exists for demos and for clients trying the feature out. It is refused when
`NODE_ENV=production`, both when it is saved and when a payment is made.

### 3. Paying

- **Fee card → Pay online**, on the student's **Fees** page and on the parent's child page.
- Amounts are whole rupees, between ₹1 and the balance. The payer chooses one of:
  - what's due now (the overdue part, or else the next instalment);
  - the whole balance;
  - any amount, unless head office has turned that off.
- `fee_online_payments` keeps one row per attempt: the payer (student or parent), the amount, the
  gateway order, and the status (`CREATED`, `PAID` or `FAILED`).
- A payment counts as paid only on proof from Razorpay. There are three ways that proof can
  arrive, in any order:
  1. **Checkout signature:** Razorpay's HMAC of `order_id|payment_id` under the key secret, which
     the browser passes back.
  2. **Webhook:** `POST /fees/online/webhook/:clientId`, signed with the client's webhook secret.
     It has no session, and works even if the licence has since lost fees.
  3. **Check with Razorpay:** staff ask the gateway about an order that never came back.

  Settling is one transaction. It claims the row (`CREATED` or `FAILED` becomes `PAID`; only the
  first caller succeeds), then numbers a normal receipt with mode `ONLINE`, recorded as the payer.
  Duplicates and late arrivals do nothing.

- A failed attempt stays retryable: Razorpay lets the payer try again on the same order.
- At most 10 unfinished payments per payer in 10 minutes.

### 4. Paying twice

A family may pay online while also paying at the office. Since the money has already been taken,
the online receipt is still issued for the full amount. What went beyond the balance is stored as
`excess`, and the payer is told the centre will refund it. Staff see it under **Online payments →
To refund** and refund it from the Razorpay dashboard. The balance never goes below zero.

### 5. Staff

- **Fees → Online payments** (`fees:collect`) lists every attempt: who paid (student or parent),
  its status, and its receipt.
- For a payment that never finished, **Check with Razorpay** asks the gateway what happened.
- Notifications are the usual "Fee payment received" to the student and their parents.

## Consequences

- A client switching from Razorpay test to live keys only needs to replace the keys.
- Razorpay accounts must have **automatic capture** on. Authorised but uncaptured payments are
  not settled.
- Not done:
  - refunds from inside Examora (done in the Razorpay dashboard);
  - other gateways (the service is Razorpay-shaped, but small);
  - a convenience fee passed on to the payer;
  - GST invoices.
