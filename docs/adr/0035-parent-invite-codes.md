# ADR-0035: Parents sign up with an invite code (licensing phase 12)

Status: Accepted
Date: 2026-11-30
Deciders: Engineering, product owner

## Context

Every parent login so far was made by a coordinator (ADR-0030). That means typing each parent's
details and handing over a starting password, which doesn't scale to a new batch of 60 families.
It also leaves the coordinator holding passwords.

Open sign-up isn't an option either. Anyone claiming to be a parent would see a child's attendance,
fees and results.

## Decisions

### 1. Invite codes

- A coordinator makes a code for a student under **Centre → Parents**: one at a time, or as
  **invite slips** for every student without a parent login, printed two to a row on A4.
- A code reads like `KV7Q-M2XD`: eight characters from an alphabet without 0/O or 1/I/L, so it
  survives being read out or copied off paper.
- It works for **30 days** and for **up to two parents**.
- Making a new code cancels the old one, and staff can cancel a code outright.
- **Only a hash is stored:** SHA-256 of client id plus code. The code is shown once, when made.
  Staff later see only its last four characters, how many have used it, and its expiry.

### 2. Joining

- **New parents:** at **/join** on the website (linked from the Parent sign-in), a parent:
  1. enters the code;
  2. sees only "Parent of Kavya M., Nashik – College Road, Vijay Design Studio";
  3. creates their login: name, relation, email, mobile, password and acceptance of the terms.

  They are then signed in to **My children**.

- **Existing parents** add another child under **My children → Add a child** with a code.
- **Account:** a GUARDIAN user with consent recorded, linked to the child with the chosen
  relation, and the parent's centre recomputed (ADR-0030). An email that already has a login is
  sent to sign in and add the child instead; no second account is made.
- **Coordinators** at the child's centre are told who joined, so a wrong person can be unlinked.

### 3. Safety

- Both public routes are throttled: checking a code 10 a minute, joining 5 a minute. Every failed
  code gets the same message, revealing nothing about other codes.
- With 31⁸ (about 850 billion) possible codes, a code that dies after 30 days or two uses, and
  that throttle, guessing isn't practical.
- Codes need the `parents` licence module.
- A code belongs to the whole client, not the caller's centre. A parent at Pune can add a child at
  Nashik, so code lookups run across the client explicitly.

### 4. A parent's centre can change mid-session

The centre a request is limited to comes from the access token (ADR-0024), which lasts up to 15
minutes. Adding a child at another centre makes the parent client-wide. The website therefore
renews the session straight after adding a child (`refreshSession()` in the auth client), or the
new child's pages would fail until the token renewed.

## Consequences

- Coordinators can still make parent logins themselves (ADR-0030), for families without email.
- Not done:
  - SMS delivery of codes to the guardian phone on file;
  - QR codes on slips;
  - verifying the parent's email before first sign-in. The code is the proof of relationship;
    email verification is offered as for any account.
- **Known gap:** the same token staleness applies when a coordinator links a parent to a child at
  another centre. That parent sees the new child after their token renews (at most 15 minutes) or
  after signing in again.
