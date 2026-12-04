import type { Metadata } from "next";
import ServicePage from "@/components/ServicePage";

export const metadata: Metadata = {
  title: "Houston Car Service | Private Chauffeur | Jean Limo",
  description:
    "Houston car service with flat rates, professional chauffeurs, and late-model sedans, SUVs, and Sprinters. Airport transfers, corporate travel, and hourly service across Greater Houston.",
  alternates: {
    canonical: "https://jeanlimo.com/houston-car-service",
  },
  openGraph: {
    title: "Houston Car Service | Private Chauffeur | Jean Limo",
    description:
      "Houston car service with flat rates and professional chauffeurs. Airport, corporate, and hourly transportation across Greater Houston.",
    url: "https://jeanlimo.com/houston-car-service",
  },
};

const serviceSchema = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "Houston Car Service",
  description:
    "Private Houston car service with flat rates, flight monitoring, and professional chauffeurs. Sedan, SUV, and Sprinter options for airport transfers, corporate travel, and hourly service.",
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
  serviceType: "Car Service",
};

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceSchema) }}
      />
      <ServicePage
        kicker="Houston car service"
        title="Houston Car Service"
        intro="Jean Limo provides private car service throughout Greater Houston. Choose a business sedan, full-size SUV, or Sprinter van with a professional chauffeur for airport transfers, corporate meetings, point-to-point trips, or hourly as-directed service. Rates are flat and confirmed before you book, with no surge pricing."
        points={[
          "Business sedans, SUVs, and Sprinter vans",
          "Flat rates with gratuity and fuel included on most Greater Houston trips",
          "IAH and Hobby airport transfers with flight monitoring",
          "Hourly chauffeur service (2-hour minimum)",
          "Corporate and executive transportation",
          "24/7 dispatch",
          "Licensed, insured, and background-checked chauffeurs",
        ]}
        sections={[
          {
            heading: "Reliable Houston Car Service",
            body: "Whether you need a one-way airport transfer or a chauffeur for several hours, you get a clean late-model vehicle and a driver who confirms the itinerary in advance. Most trips within Greater Houston are priced as flat rates that include gratuity and fuel.",
          },
          {
            heading: "Vehicle Options",
            body: "Business sedans (Mercedes E-Class, BMW 5 Series class or similar) for up to 3 passengers. Full-size SUVs for up to 6 passengers and more luggage. Mercedes-Benz Sprinter vans for groups. Tell us your passenger count and luggage needs when booking.",
          },
          {
            heading: "Areas We Serve",
            body: "Greater Houston including Downtown, the Galleria, River Oaks, Memorial, Sugar Land, Katy, The Woodlands, Energy Corridor, Texas Medical Center, and surrounding communities. We also handle Galveston cruise port transfers and longer trips with published per-mile rates over 100 miles.",
          },
        ]}
        relatedLinks={[
          { href: "/houston-black-car-service", label: "Black Car Service" },
          { href: "/houston-limo-service", label: "Limo Service" },
          { href: "/iah-airport-car-service", label: "IAH Airport" },
          { href: "/hou-airport-car-service", label: "Hobby Airport" },
          { href: "/houston-chauffeur-service", label: "Hourly Chauffeur" },
          { href: "/houston-sprinter-van-service", label: "Sprinter Van" },
          { href: "/houston-to-galveston", label: "Galveston Cruise" },
          { href: "/sugar-land-car-service", label: "Sugar Land" },
          { href: "/katy-car-service", label: "Katy" },
          { href: "/downtown-houston-car-service", label: "Downtown" },
        ]}
        faqs={[
          {
            q: "What is included in Houston car service rates?",
            a: "Most Greater Houston point-to-point trips include gratuity and fuel in the flat rate. Get an exact quote online before you book.",
          },
          {
            q: "Do you offer airport car service?",
            a: "Yes. We provide transfers to and from IAH and Hobby with flight monitoring when you share your flight number.",
          },
          {
            q: "Is hourly car service available?",
            a: "Yes. Hourly chauffeur service starts with a 2-hour minimum and includes unlimited stops within Greater Houston (subject to included mileage).",
          },
          {
            q: "What vehicles can I book?",
            a: "Business sedan, full-size SUV, or Mercedes-Benz Sprinter van, depending on passengers and luggage.",
          },
          {
            q: "How far in advance should I book?",
            a: "Same-day bookings are often available, but booking ahead is recommended for early morning or peak travel times. Instant quotes are available online 24/7.",
          },
        ]}
      />
    </>
  );
}
