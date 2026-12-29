# Jean Limo booking chat — staged implementation

Prepared from main commit 47cd15d94f49f87f75b1c2946cff2fa0c2da49cb. The feature is gated by environment variables and is **not deployed**. No customer messages were sent and no production database changes were made.

## Included
- Separate guest–chauffeur and dispatcher–chauffeur rooms scoped to the currently assigned driver and the booking UUID.
- A responsive standalone black/gold chat screen for signed-in customers, chauffeurs, dispatchers and invited guests.
- Server-authorized message history, read status and user-initiated one-time location sharing.
- On-the-way and arrived SMS append private guest links with random 256-bit credentials. The database stores only token hashes. Tokens expire in 24 hours and stop working after completion, cancellation, or a different driver assignment.
- Existing SMS delivery continues if link creation fails. Existing personal phone contact behavior is unchanged when the feature is off.
- The frontend checks for new messages every four seconds while visible. It is not a background push service or WebSocket subscription.

## Safe rollout
1. Create a development branch in GitHub and apply the patch to the exact baseline (or inspect/rebase against any newer changes).
2. Install the repository's pinned dependencies and run the full Next.js build and lint. Run `node --test tests/ride-chat.test.cjs` with Node 24+.
3. Use a separate development database or Supabase branch, with synthetic bookings/drivers and a test-only SMS destination. Apply `docs/ride-chat-schema.sql` using a database migration; it adds two RLS-enabled tables and grants access only to the server-side service role. Verify anon and authenticated roles cannot select them. Confirm both the website and the preview use their intended Supabase project.
4. Enable `RIDE_CHAT_ENABLED=true` on the server and `NEXT_PUBLIC_RIDE_CHAT_ENABLED=true` at frontend build time only in the development environment. The existing `SESSION_SECRET` (or existing Stripe signing fallback) must be configured and at least 32 characters; no secret is hardcoded. Keep Supabase service role keys server-side.
5. Verify each role on separate devices. Test wrong driver/booking, expired/cancelled link, reassignment, two distinct return booking rows, location permission denied, poor network, message retry, and mobile layout. Confirm no preview sends real customer SMS: stub Telnyx for testing. Guest SMS links use the production hostname by design; verify the link route on the production domain before enabling real status texts.
6. Before enabling customer private chat in production, strengthen the existing driver and passenger email/last-four authentication (e.g., time-limited email/SMS verification, login rate limits) and review driver/customer phone exposure in the existing booking screens. Existing signed sessions are reused in this patch; it is not end-to-end encrypted. Ensure users understand that anyone who receives a valid guest link can use it until expiry.
7. Confirm retention policy, implement pruning of expired link rows and old chat history, and decide whether to add notifications for messages when the app is closed. The first screen returns up to the latest 200 messages; add pagination for longer histories.
8. Only after the tested site has been deployed with the schema and security review completed, enable the feature flags in production.

## Not yet included
- Photo attachments (needs a private storage bucket, file validation and time-limited signed downloads).
- Native iOS/Android push notifications (needs APNs/FCM credentials and device token registration).
- Background real-time WebSockets; current implementation uses secure same-origin polling because the existing app uses its own signed-session cookies, not Supabase Auth JWTs.
- Live location streaming: existing GPS tracking was left unchanged. Chat supports explicit, one-time location sharing.
- No full dependency build, browser rendering, or real Supabase integration test was possible in the staging workspace.

## Verification
Nine isolated unit tests passed against mocked records, covering enabled gating, token hashing, expiry, booking isolation, role separation, trip closure, authorization and read receipts. JavaScript and server TypeScript parsed successfully. The supplied patch is tested to apply against the fetched source baseline. A full integration test is still required.

## Step-up verification release
The first production deployment of the messaging page is published with chat disabled. The verification migration adds a service-role-only table and two SECURITY INVOKER functions to throttle and consume codes atomically. Drivers and signed-in passengers must verify with a one-time SMS sent to their registered account phone. Dispatchers must verify by email. Codes expire in ten minutes, allow five attempts, and are rate-limited to one request per minute and five per account per hour. Verified browser sessions expire after eight hours and are bound to the original login cookie. Guest invitation holders still use their opaque expiring token. No provider errors with message contents are logged.

**Production configuration:**
- `RIDE_CHAT_VERIFICATION_SECRET`: dedicated server-only secret, at least 32 characters; separate from the existing login session secret.
- `RIDE_CHAT_ENABLED=true` plus `RIDE_CHAT_LAUNCH_MODE=pilot` and `RIDE_CHAT_PILOT_BOOKING_ID=<test booking UUID>`: one explicitly designated test reservation only. General UI buttons stay hidden when `NEXT_PUBLIC_RIDE_CHAT_ENABLED` is not true; direct authenticated chat links to the test booking can be used.
- `RIDE_CHAT_GUEST_SMS_ENABLED`: leave false in pilot. After testing, set true only when ready to append private guest links to real status SMS.
- For approved broad launch set `RIDE_CHAT_LAUNCH_MODE=live` and `NEXT_PUBLIC_RIDE_CHAT_ENABLED=true` in production only. Keep the preview disabled and preserve existing messaging.
- To halt chat, set `RIDE_CHAT_ENABLED=false` and redeploy (or remove the live mode and redeploy). No database data needs to be removed.

Run `node --test tests/ride-chat.test.cjs` using Node 24+; the tests use mocked DB, SMS and email. The remote verification migration may be tested with a synthetic hashed subject inside a rolled-back SQL transaction. Do not insert real or synthetic reservations without approval. Before broader activation verify delivery, correct code, role separation, sender/receiver text, location permissions, and read receipts from separate devices using a designated test reservation. Retention policy, pruning, portal-wide authentication/rate limits, and closed-app push notifications remain separate work.

### Private pilot test procedure
Sign in at `/driver.html` or `/dispatch` in the same browser before opening the corresponding private chat URL. Use `/ride-chat.html#role=driver&channel=dispatch&booking=REPLACE_WITH_TEST_UUID` for the assigned driver and `/ride-chat.html#role=dispatcher&channel=dispatch&booking=REPLACE_WITH_TEST_UUID` for dispatch. A signed-in test passenger can use `/ride-chat.html#role=customer&channel=guest&booking=REPLACE_WITH_TEST_UUID`. Click **Send verification code** and enter the code privately; never share it. The public status endpoint reports `pilot: true` when configured and leaves `enabled: false` until broad launch. Test booking identifiers remain in Netlify environment settings, not the repository. Keep automatic guest-status text links disabled until explicitly approved.

Chat uses its own server-only `RIDE_CHAT_VERIFICATION_SECRET` (at least 32 characters) to hash one-time codes and sign step-up verification cookies. The separate key does not replace or rotate the existing login session secret. The status endpoint reports `pilotConfigured` as a non-sensitive readiness signal; it never reports the key or booking UUID. The pilot should be tested before any broad rollout.

### Pilot buttons in the portals
The driver, dispatch and customer booking API responses now carry a per-reservation `chatEnabled` boolean. The server sets it only for an assigned booking allowed by the active launch mode; driver-available auction rows never receive a chat button. All three portals read this field instead of a global browser flag. In pilot mode the buttons appear only for the selected test reservation. Other reservations remain unaffected, and the chat API still enforces session, booking ownership and verification checks independently. The automatic guest-status SMS flag remains unchanged.

### Email verification fallback
Drivers and passengers can choose either SMS or email, sent exclusively to the registered contact on their account. The two delivery channels share the same per-account cooldown, hourly limit and one-time code database record; the newest requested code supersedes earlier codes. Dispatch remains email-only. The UI distinguishes provider submission from confirmed delivery. Server logs include only non-content delivery metadata (SMS provider message identifier and email acceptance), never verification codes, destination addresses or provider error payloads.

### Signed-in chat without a second code (private pilot)
Signed-in customers, assigned chauffeurs, and authorized dispatchers no longer need a chat-only verification code. The API still checks the signed portal session, booking ownership, current driver assignment, pilot scope, channel separation, active status, and trip closure. Existing cached clients can dismiss a stale verification screen without sending a code. Production signed-in chat fails closed without a sufficiently long configured session signing secret (or existing Stripe signing fallback).

Guests who open an invitation link without a portal session must now verify with a code sent only to their reservation's registered phone or email. The existing per-customer cooldown and rate limit, one-time code expiration, and HTTP-only verification cookie apply. The cookie is bound to the invitation token and customer, and cannot bypass link expiry or reassignment. Automatic invitation SMS settings and the pilot scope are unchanged. The existing email/last-four customer and driver logins remain weaker than full authentication; strengthen and rate-limit those primary logins before broadly enabling private chat for real passengers. No database migration is required for this change.
