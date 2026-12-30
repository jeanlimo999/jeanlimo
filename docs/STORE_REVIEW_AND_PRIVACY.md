# Store review and privacy operations

## Review access (customer app)

Open Jean Limo at /app, choose **My Reservations**, then **Try demo reservations**. No login credentials or purchase are required for this sample customer experience. Reviewers can inspect sample upcoming and past rides, profile, reservation change and cancellation, and simulated chauffeur chat. Demo changes and messages are local to that screen. No real customer, booking, chauffeur, payment, dispatch or chat service is connected. Live GPS and push delivery are not simulated as real services. Exit demo to access the normal quote flow and sign-in. Do not submit or pay for a real reservation as part of demo testing.

The normal account and payment flow was not modified. A reviewer who needs to test actual authenticated deliveries or live GPS must be provided a separately controlled test environment; never give a reviewer a real customer's email or phone PIN.

## Account deletion requests

Public route: /delete-account. Both the native wrapper's account screen and website customer portal link to it. The request opens a pre-addressed email to info@jeanlimo.com; this is a manual support queue, not automatic data erasure.

When a request arrives, verify the sender through an existing verified contact channel; don't ask for a card, password or PIN by email. Record the request and follow up promptly. Resolve active trips independently (do not automatically cancel or refund). Identify the relevant customer by verified identity and review associated profile, saved addresses, reservations, requests, guest links, chat content, notification subscriptions, location or service logs, and processor records. Preserve only data required for accounting/tax, legitimate security, fraud, legal or dispute purposes; document the basis and retention. Delete or de-identify remaining data, revoke access including active sessions where appropriate, and ask service providers to delete associated data as applicable.

Important: bookings can be re-imported from Stripe checkout sessions at sign-in. A deletion operator must address the Stripe re-import path so retained historical payment data cannot silently recreate a deleted account. Do not run direct database deletes while active trips are linked or without verifying foreign-key effects; clients have cascading bookings and addresses. Implement a durable deletion/re-import suppression mechanism before automating destructive processing. Keep a secure, minimal record of verified requests and their outcomes. Confirm completion and any lawful limitations with the requester.

The privacy policy includes the website and app's actual use of payment, hosting, maps, analytics, booking, messaging and notification services. Reassess retention and Google Data safety declarations whenever live features or processors change. This document is an operational checklist, not legal advice.
