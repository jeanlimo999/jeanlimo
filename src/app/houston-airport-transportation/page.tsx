import type { Metadata } from "next";
import ServicePage from "@/components/ServicePage";

export const metadata: Metadata = {
  title: "Houston Airport Transportation | IAH & Hobby | Jean Limo",
  description:
    "Houston airport transportation to and from IAH and Hobby. Flat-rate private car service with flight monitoring, meet & greet options, and sedan, SUV, or Sprinter vehicles.",
  alternates: {
    canonical: "https://jeanlimo.com/houston-airport-transportation",
  },
  openGraph: {
    title: "Houston Airport Transportation | IAH & Hobby | Jean Limo",
    description:
      "Private Houston airport transportation with flight monitoring and flat rates. Sedan, SUV, and Sprinter transfers to and from IAH and Hobby.",
    url: "https://jeanlimo.com/houston-airport-transportation",
  },
};

const serviceSchema = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "Houston Airport Transportation",
  description:
    "Private airport transportation to and from George Bush Intercontinental (IAH) and William P. Hobby (HOU) airports. Flight monitoring, flat rates, and professional chauffeurs.",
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
  serviceType: "Airport Transportation",
};

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceSchema) }}
      />
      <ServicePage
        kicker="Houston airport transportation"
        title="Houston Airport Transportation"
        intro="Private airport transportation to and from George Bush Intercontinental Airport (IAH) and William P. Hobby Airport (HOU). Jean Limo monitors your flight when you share the number, provides flat-rate pricing, and offers sedan, SUV, or Sprinter options. Meet and greet is available at select IAH terminals."
        image="/fleet/suv.jpg"
        highlight={{
          kicker: "Flight Monitoring Included",
          title: "We Adjust for Delays",
          body: "Share your flight number at booking. We track the flight so your chauffeur is ready whether you land early or late.",
          cta: "Get Instant Quote",
          href: "/#quote",
        }}
        points={[
          "Transfers to and from IAH and Hobby",
          "Flight monitoring when you share your flight number",
          "Meet and greet available at IAH Terminals A, B, and C",
          "Business Sedan, SUV, or Sprinter",
          "Flat rates on most Greater Houston trips",
          "Professional, background-checked chauffeurs",
          "24/7 dispatch for early and late flights",
        ]}
        sections={[
          {
            heading: "IAH and Hobby Coverage",
            body: "We handle arrivals and departures at both Houston airports. For IAH domestic flights at Terminals A, B, or C, meet and greet inside at baggage claim is available. For Terminal D or international arrivals processing through Terminal E, we meet you curbside. Hobby transfers are door-to-door with clear pickup instructions.",
          },
          {
            heading: "How Airport Transfers Work",
            body: "Book online with your flight details and addresses. We confirm the reservation, monitor the flight, and send pickup instructions. Your chauffeur arrives in a clean late-model vehicle. Gratuity and fuel are included on most Greater Houston airport runs.",
          },
          {
            heading: "Popular Airport Routes",
            body: "Sugar Land, Downtown Houston, Galleria, The Woodlands, Katy, Energy Corridor, Texas Medical Center, River Oaks, and Memorial. Drive times vary with traffic; we build buffers into departure pickups and adjust arrivals based on real-time flight status.",
          },
          {
            heading: "Tips for Smooth Airport Transfers",
            body: "Always share your flight number. For international arrivals, allow time for customs. Mention large groups or extra luggage so we can recommend an SUV or Sprinter. Early morning and late-night flights are covered with 24/7 dispatch.",
          },
        ]}
        relatedLinks={[
          { href: "/iah-airport-car-service", label: "IAH Airport Car Service" },
          { href: "/hou-airport-car-service", label: "Hobby Airport" },
          { href: "/houston-black-car-service", label: "Black Car Service" },
          { href: "/houston-sprinter-van-service", label: "Sprinter Van" },
          { href: "/sugar-land-to-iah", label: "Sugar Land to IAH" },
          { href: "/sugar-land-car-service", label: "Sugar Land" },
          { href: "/katy-car-service", label: "Katy" },
          { href: "/downtown-houston-car-service", label: "Downtown" },
          { href: "/the-woodlands-car-service", label: "The Woodlands" },
        ]}
        faqs={[
          {
            q: "Do you track flights for Houston airport pickups?",
            a: "Yes. Provide your flight number and we monitor it so your chauffeur can adjust for delays or early arrivals.",
          },
          {
            q: "Which airports do you serve?",
            a: "George Bush Intercontinental (IAH) and William P. Hobby (HOU).",
          },
          {
            q: "Is meet and greet available?",
            a: "Meet and greet is available at IAH Terminals A, B, and C. For other terminals and Hobby, we coordinate curbside or designated pickup points.",
          },
          {
            q: "Can I book a Sprinter for an airport transfer?",
            a: "Yes. Sprinter vans are available for groups with more passengers or luggage.",
          },
          {
            q: "Are rates flat for airport trips?",
            a: "Yes, most Greater Houston airport transfers are flat rate with gratuity and fuel included. Get an instant quote online.",
          },
          {
            q: "Do you offer round-trip airport transportation?",
            a: "Yes. You can book both directions in one reservation.",
          },
        ]}
      />
    </>
  );
}
