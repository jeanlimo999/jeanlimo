import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Delete Account and Data",
  description: "Request deletion of your Jean Limo account and associated personal information.",
  alternates: { canonical: "https://jeanlimo.com/delete-account" },
};

const requestLink = "mailto:info@jeanlimo.com?subject=" + encodeURIComponent("Jean Limo account and data deletion request") +
  "&body=" + encodeURIComponent("Hello Jean Limo,\n\nI request deletion of my Jean Limo account and associated personal information.\n\nBooking email:\nBooking confirmation (if known):\n\nPlease contact me to verify this request and confirm the next steps.");

export default function DeleteAccountPage() {
  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 px-4 py-16">
      <div className="max-w-2xl mx-auto">
        <h1 className="font-serif text-3xl text-yellow-500 mb-3">Delete account and data</h1>
        <p className="text-zinc-300 leading-relaxed">Jean Limo LLC provides a way to request deletion of your Jean Limo app account and associated personal information, even if you no longer have the app installed.</p>
        <section className="mt-7 rounded-2xl border border-yellow-600/25 bg-zinc-900 p-5">
          <h2 className="text-xl font-semibold">Request account deletion</h2>
          <ol className="mt-3 list-decimal pl-5 space-y-3 text-sm text-zinc-300 leading-relaxed">
            <li>Email <a className="text-yellow-400 underline" href="mailto:info@jeanlimo.com">info@jeanlimo.com</a> from the email address used for your booking, if possible.</li>
            <li>State that you want your Jean Limo account and associated data deleted. Include your booking email and, optionally, your confirmation number. Do not include your PIN, password, or card details.</li>
            <li>We will contact you to verify your identity, review any active rides or required records, and confirm the next steps.</li>
          </ol>
          <a href={requestLink} className="mt-6 block w-full rounded-xl bg-yellow-500 py-4 text-center font-semibold text-black hover:bg-yellow-400">Email deletion request</a>
          <p className="mt-3 text-xs text-zinc-400">This button opens a pre-addressed email. You can also send the request directly to the address above from any email service.</p>
        </section>
        <section className="mt-7 space-y-3 text-sm text-zinc-300 leading-relaxed">
          <h2 className="text-lg font-medium text-yellow-400">What happens to your data?</h2>
          <p>After verification, we handle deletion of your account and related personal data, such as your profile, saved addresses, associated ride communications and notification subscriptions, subject to necessary retention. We may retain limited records required for tax, accounting, security, fraud prevention, dispute resolution or other legal obligations; we restrict their use to those purposes.</p>
          <p>Sending this request does not automatically cancel an upcoming ride or issue a refund. If you have a current booking, contact us so we can help resolve it. We will respond to your request and explain any information we must retain.</p>
          <p>For questions, call <a href="tel:+12819170085" className="text-yellow-400 underline">281-917-0085</a> or read our <a href="/privacy" className="text-yellow-400 underline">Privacy Policy</a>.</p>
        </section>
        <div className="mt-8 flex flex-wrap gap-4 text-yellow-500"><a href="/app" className="hover:underline">← Back to app</a><a href="/" className="hover:underline">Back to website</a></div>
      </div>
    </main>
  );
}
