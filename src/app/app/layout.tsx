import type { Metadata } from "next";
import Script from "next/script";

export const metadata: Metadata = {
  title: "Jean Limo",
  icons: { apple: "/jl-icon-192.png" },
  description: "Book Houston black car, airport and chauffeur rides with Jean Limo.",
  applicationName: "Jean Limo",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Jean Limo",
  },
  formatDetection: { telephone: false },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <><link rel="stylesheet" href="/ride-notifications.css?v=1" /><Script src="/ride-notifications.js?v=1" strategy="afterInteractive" />{children}</>;
}
