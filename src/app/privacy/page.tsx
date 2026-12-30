import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Jean Limo LLC handles information for its website, booking app and ride services.",
  alternates: { canonical: "https://jeanlimo.com/privacy" },
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 px-4 py-16">
      <div className="max-w-2xl mx-auto">
        <h1 className="font-serif text-3xl text-yellow-500 mb-2">Privacy Policy</h1>
        <p className="text-sm text-zinc-400 mb-6">Jean Limo LLC · Updated December 30, 2026</p>
        <div className="space-y-6 text-sm text-zinc-300 leading-relaxed">
          <p>This policy applies to the Jean Limo app, jeanlimo.com, our customer reservation portal, and related chauffeur and dispatch services. Jean Limo LLC is responsible for the information described here.</p>

          <h2 className="text-lg text-yellow-400 font-medium">Information We Collect</h2>
          <ul className="list-disc pl-5 space-y-2">
            <li><strong>Contact and account information:</strong> name, email, phone, company (if provided), saved addresses, account identifiers and sign-in/session information.</li>
            <li><strong>Reservation and trip information:</strong> pickup and drop-off locations, dates, times, selected vehicle, passenger and luggage counts, flight details, confirmation numbers, fares, ride history, requests and notes.</li>
            <li><strong>Payments:</strong> checkout and payment information processed by Stripe. We receive transaction and booking information such as payment status, amount, receipt and payment reference. Full card details are entered in Stripe's checkout, not stored by Jean Limo in the app.</li>
            <li><strong>Ride communications:</strong> messages sent between the passenger, chauffeur and dispatch, message timestamps, delivery and unread status, verification and notification information when those features are available.</li>
            <li><strong>Location:</strong> addresses entered for quotes and reservations. The driver portal can collect precise chauffeur GPS during ride operations and show the assigned chauffeur's location to the customer. Mapping services may receive locations used to calculate routes or display maps.</li>
            <li><strong>Technical information:</strong> cookies, session and device/browser information, IP address, page and app interactions, diagnostics, and push notification subscription details when notifications are enabled.</li>
          </ul>

          <h2 className="text-lg text-yellow-400 font-medium">How We Use Information</h2>
          <p>We use information to provide quotes, book and manage rides, authenticate customers, coordinate chauffeurs and dispatch, track assigned rides, process payments and refunds, respond to support or change requests, communicate ride updates, secure our systems, prevent fraud, analyze service performance and meet legal and accounting obligations. We do not sell your personal information.</p>

          <h2 className="text-lg text-yellow-400 font-medium">Who Receives Information</h2>
          <p>We share information needed to provide a ride with assigned chauffeurs, authorized dispatch staff and transportation partners when appropriate. We use service providers for hosting (Netlify), database services (Supabase), payment processing (Stripe), route maps and address suggestions (Google Maps), website and app usage analytics (Google Analytics), email and text delivery (including Google email services and Telnyx), and supported browser push services. Providers receive information needed for their functions; their own privacy practices may also apply. We may disclose information when required by law, to protect safety or security, or to resolve disputes.</p>

          <h2 className="text-lg text-yellow-400 font-medium">Chat, Notifications and SMS</h2>
          <p>Ride chat is intended for coordinating a reservation with its authorized participants. Chat messages and delivery information may be stored to support the conversation and resolve service or safety issues. Messaging-rule acceptance, block choices and reports may be recorded. Authorized dispatch staff may review reported messages and related reservation information to address safety concerns. Optional push notifications use browser or device subscription information to deliver ride-related alerts; notification previews are designed not to include private message text or addresses. You can disable notifications and sound in the supported settings or device/browser permissions.</p>
          <p>Text message consent is collected separately via an unchecked checkbox on the booking form where offered. Consent is not a condition of purchase. Message frequency varies; message and data rates may apply. Reply STOP to opt out or HELP for assistance. We honor opt-out requests promptly. SMS opt-in information and consent are not shared with third parties for their own marketing.</p>

          <h2 className="text-lg text-yellow-400 font-medium">Security and Retention</h2>
          <p>We use reasonable administrative and technical safeguards, including encrypted connections, access controls and session-based authentication. No system can guarantee absolute security. We keep account and ride information, messages, notification records and related logs only as needed to provide the services, operate and secure the systems, address support or disputes and meet accounting, tax and other legal requirements. Required transaction records may be retained after an account is deleted; other associated personal information is deleted or de-identified as appropriate following a verified request.</p>

          <h2 className="text-lg text-yellow-400 font-medium" id="account-deletion">Your Choices and Account Deletion</h2>
          <p>You may contact us to request access to, correction of or deletion of your personal information. To request deletion of your Jean Limo account and associated data, visit our <a className="text-yellow-400 underline" href="/delete-account">Delete account and data</a> page. We verify the account before processing a request, explain any necessary retention and respond as promptly as reasonably possible. Where applicable, we will also ask relevant service providers to delete associated data, subject to lawful retention requirements.</p>

          <h2 className="text-lg text-yellow-400 font-medium">Contact</h2>
          <p>For privacy questions or requests, contact Jean Limo LLC at <a className="text-yellow-400 underline" href="mailto:info@jeanlimo.com">info@jeanlimo.com</a>, <a href="tel:+12819170929">281-917-0929</a> or <a href="tel:+12819170085">281-917-0085</a>.</p>
        </div>
        <div className="mt-8 flex flex-wrap gap-4 text-yellow-500"><a href="/app" className="hover:underline">← Back to app</a><a href="/" className="hover:underline">Back to website</a></div>
      </div>
    </main>
  );
}
