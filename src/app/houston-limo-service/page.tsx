import type { Metadata } from "next";
import ServicePage from "@/components/ServicePage";

export const metadata: Metadata = {
  title: "Houston Limo Service | Private Chauffeur | Jean Limo",
  description:
    "Houston limo service with professional chauffeurs, flat rates, and late-model sedans, SUVs, and Sprinters. Airport transfers, corporate travel, and hourly service across Greater Houston.",
  alternates: {
    canonical: "https://jeanlimo.com/houston-limo-service",
  },
  openGraph: {
    title: "Houston Limo Service | Private Chauffeur | Jean Limo",
    description:
      "Houston limo service with professional chauffeurs, flat rates, and late-model vehicles. Airport, corporate, and hourly service across Greater Houston.",
    url: "https://jeanlimo.com/houston-limo-service",
  },
};

const serviceSchema = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "Houston Limo Service",
  description:
    "Private Houston limo and chauffeur service with flat rates, flight monitoring, and professional drivers. Sedan, SUV, and Sprinter options for airport, corporate, and hourly travel.",
  provider: {
    "@type": "LocalBusiness",
    name: "Jean Limo LLC",
    telephone: "+12819170085",
    address: {
      "@type": "PostalAddress",
      streetAddress: "11002 Myrtle Dr",
      addressLocality: "Sugar Land",
      addressRegion: "TX",
      postalCode: "77498",
      addressCountry: "US",
    },
  },
  areaServed: {
    "@type": "City",
    name: "Houston",
  },
  serviceType: "Limo Service",
};

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceSchema) }}
      />
      <ServicePage
        kicker="Houston limo service"
        title="Houston Limo Service"
        intro="Jean Limo provides private limo and chauffeur service throughout Greater Houston. Book a business sedan, full-size SUV, or Mercedes-Benz Sprinter with a professional, background-checked chauffeur for airport transfers, corporate meetings, special events, or as-directed hourly service. Every ride is confirmed by dispatch with a clear flat rate before you book."
        points={[
          "Business sedans, full-size SUVs, and Sprinter vans",
          "Flat rates with gratuity and fuel included on most Greater Houston trips",
          "Airport transfers to IAH and Hobby with flight monitoring",
          "Hourly chauffeur service (2-hour minimum)",
          "Corporate and executive travel",
          "24/7 dispatch and no surge pricing",
          "Licensed, insured, and background-checked chauffeurs",
        ]}
        sections={[
          {
            heading: "What Our Houston Limo Service Includes",
            body: "You get a professional chauffeur, a clean late-model vehicle, and a fixed price confirmed before pickup. We handle airport runs with flight monitoring, point-to-point trips, and hourly as-directed service for multiple stops. Most local trips include gratuity and fuel.",
          },
          {
            heading: "Vehicle Options",
            body: "Business sedans seat up to 3 passengers. Full-size SUVs (Suburban or Yukon XL class) seat up to 6 with more luggage space. Mercedes-Benz Sprinter vans are available for groups up to 14 passengers depending on configuration and luggage. Tell us your passenger and bag count for the right recommendation.",
          },
          {
            heading: "Common Uses",
            body: "IAH and Hobby airport transfers, corporate roadshows, client entertainment, weddings, nights out, Galveston cruise port runs, and hourly chauffeur service across Downtown, the Galleria, River Oaks, Sugar Land, Katy, The Woodlands, and the Energy Corridor.",
          },
        ]}
        relatedLinks={[
          { href: "/houston-black-car-service", label: "Black Car Service" },
          { href: "/iah-airport-car-service", label: "IAH Airport" },
          { href: "/hou-airport-car-service", label: "Hobby Airport" },
          { href: "/houston-chauffeur-service", label: "Hourly Chauffeur" },
          { href: "/houston-sprinter-van-service", label: "Sprinter Van" },
          { href: "/houston-to-galveston", label: "Galveston Cruise" },
          { href: "/sugar-land-car-service", label: "Sugar Land" },
          { href: "/katy-car-service", label: "Katy" },
          { href: "/downtown-houston-car-service", label: "Downtown" },
          { href: "/galleria-car-service", label: "Galleria" },
        ]}
        faqs={[
          {
            q: "What vehicles are available for Houston limo service?",
            a: "Business sedans, full-size SUVs, and Mercedes-Benz Sprinter vans. Capacity depends on passengers and luggage.",
          },
          {
            q: "Is gratuity included in the rate?",
            a: "Yes, on standard point-to-point rates within Greater Houston. Fuel is also included.",
          },
          {
            q: "Do you offer hourly limo service?",
            a: "Yes. Hourly chauffeur service is available with a 2-hour minimum for as-directed travel and multiple stops.",
          },
          {
            q: "Do you serve IAH and Hobby airports?",
            a: "Yes. We provide flat-rate transfers with flight monitoring when you share your flight number.",
          },
          {
            q: "How do I get a quote?",
            a: "Use the instant quote on the homepage or call/text Jeannie at 281-917-0929.",
          },
        ]}
      />
    </>
  );
}
