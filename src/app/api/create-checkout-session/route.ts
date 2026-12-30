import {hasReviewCookie, isReviewLogin, reviewCheckout} from "@/lib/play-review";
import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { makeConfirmationNumber } from "@/lib/booking";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2024-06-20",
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if(hasReviewCookie()||body.reviewOnly===true||isReviewLogin(body.passengerEmail)){
      if(!req.headers.get('content-type')?.startsWith('application/json')||(req.headers.get('origin')&&req.headers.get('origin')!==req.nextUrl.origin))return NextResponse.json({error:'Not authorized'},{status:403});
      return reviewCheckout(body);
    }
    const {
      price,
      tipAmount,
      tipPercent,
      vehicle,
      type,
      breakdown,
      passengerName,
      passengerPhone,
      passengerEmail,
      passengers,
      luggage,
      date,
      time,
      pickup,
      dropoff,
      flightNumber,
      notes,
      returnNotes,
      returnFlightNumber,
      returnDate,
      returnTime,
      returnPickup,
      returnDropoff,
      smsConsent,
    } = body;

    if (!price || price <= 0) {
      return NextResponse.json({ error: "Invalid price" }, { status: 400 });
    }

    const origin = req.headers.get("origin") || process.env.NEXT_PUBLIC_SITE_URL || "https://jeanlimo.com";
    const confirmation = makeConfirmationNumber();

    const receiptDescription = `Jean Limo ${confirmation}`;

    const lineItems: any[] = [
      {
        price_data: {
          currency: "usd",
          product_data: {
            name: `Jean Limo – ${vehicle?.toUpperCase() || "Vehicle"} (${
              String(type).toLowerCase() === "hourly"
                ? "hourly"
                : (returnDate || returnPickup)
                  ? "round trip"
                  : "transfer"
            })`,
            description: breakdown || "Private chauffeur service",
          },
          unit_amount: Math.round(Number(price) * 100),
        },
        quantity: 1,
      },
    ];

    if (Number(tipAmount) > 0) {
      lineItems.push({
        price_data: {
          currency: "usd",
          product_data: {
            name: "Driver tip",
            description: `${Number(tipPercent) || 0}% of ride total`,
          },
          unit_amount: Math.round(Number(tipAmount) * 100),
        },
        quantity: 1,
      });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      allow_promotion_codes: true,
      line_items: lineItems,
      customer_email: passengerEmail || undefined,
      client_reference_id: confirmation,
      payment_intent_data: {
        description: receiptDescription,
        receipt_email: passengerEmail || undefined,
      },
      metadata: {
        confirmation,
        status: "confirmed",
        vehicle: vehicle || "",
        type: type || "",
        passengerName: passengerName || "",
        passengerPhone: passengerPhone || "",
        date: date || "",
        time: time || "",
        pickup: pickup || "",
        dropoff: dropoff || "",
        breakdown: breakdown || "",
        flightNumber: String(flightNumber || "").slice(0, 20),
        notes: String(notes || "").slice(0, 400),
        returnNotes: String(returnNotes || "").slice(0, 400),
        returnFlightNumber: String(returnFlightNumber || "").slice(0, 20),
        returnDate: String(returnDate || "").slice(0, 20),
        returnTime: String(returnTime || "").slice(0, 10),
        returnPickup: String(returnPickup || "").slice(0, 400),
        returnDropoff: String(returnDropoff || "").slice(0, 400),
        passengers: String(passengers || ""),
        luggage: String(luggage || ""),
        smsConsent: smsConsent ? "true" : "false",
      },
      success_url: `${origin}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/cancel`,
    });

    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch (err: any) {
    console.error("Stripe error:", err);
    return NextResponse.json({ error: err.message || "Payment session failed" }, { status: 500 });
  }
}
