# ADR-0039: Sessions survive refresh races and server restarts (version 1.1)

Status: Accepted
Date: 2026-12-02
Deciders: Engineering, product owner

## Context

Since ADR-0006 every refresh swaps the refresh token: the old one is revoked the moment a new
one is issued. That's right for security, but two ordinary situations signed people out:

- **Two tabs refresh at once.** Since ADR-0038 the site and the staff workspace share one session.
  When the 15-minute access token runs out, both tabs refresh with the same cookie. The first
  wins; the second sends a token that was revoked a moment ago and gets a 401, and that tab
  shows the person as signed out.
- **The answer never arrives.** A reload, a closed laptop lid or a dropped connection while a
  refresh is in flight: the server has swapped the token, but the browser never got the new
  cookie, so the next refresh fails.

Separately, the browser treated _any_ failed refresh as "signed out", including the API being
briefly unreachable (a deploy or restart, a proxy error). People were sent to the sign-in page
when nothing was wrong with their session.

The responsive pass's test runs, which restart the servers often, hit both problems.

## Decisions

### 1. A short grace for a token that was just swapped

- **What's recorded:** when a refresh swaps a token, the old row records the session that
  replaced it (`refresh_tokens.replaced_by_id`).
- **When the old token still works:** for **30 seconds** after it was swapped
  (`ROTATION_GRACE_MS`), and only while that replacement session is live. It then gets a fresh
  session of its own.
- **Why it's limited this way:** signing out, changing or resetting the password, revoking the
  device, or suspending the account all revoke the replacement, so the old token is refused at
  once, even inside the 30 seconds.
- **First refresh wins:** only the first refresh records the replacement, so a racing or late
  refresh can't overwrite it.

### 2. "Can't reach the server" is not "signed out"

- **Retries:** in `auth-client`, a refresh that fails with no answer or a 5xx is retried three
  times (after 1, 2 and 4 seconds).
- **Mid-session:** if the server still can't be reached, the session is kept. That request fails
  and the page offers to try again.
- **What signs you out:** only a real refusal (401, or a licence block).
- **Opening the site:** if the server can't be reached after the retries while the page is still
  loading, the person is shown signed out, as before. There's no session to keep yet.

## Consequences

- **Security:** a stolen refresh token is usable for at most 30 seconds after the owner's own
  refresh, and only while the owner's session is live. That's the same trade-off as the "reuse
  interval" other identity providers offer. Signing out still ends everything at once.
- **Extra devices:** a refresh inside the grace starts a session of its own, so "Signed-in
  devices" can briefly list one extra entry for the same browser. It expires like any other, or
  can be signed out there.
- **Testing:** `auth.e2e-spec.ts` covers the grace, its expiry, and that signing out closes it.
