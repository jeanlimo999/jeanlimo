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
