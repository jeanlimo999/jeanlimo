import { NextResponse } from "next/server";
import { readDispatchSession } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";
import { rideChatEnabled, rideChatBookingAllowed } from "@/lib/ride-chat";

function chicagoYmd(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(d);
}

function addDays(ymd: string, days: number) {
  const [y, m, day] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, day + days));
  return dt.toISOString().slice(0, 10);
}

function bookingDay(row: any) {
  return String(row.ride_date || row.created_at || "").slice(0, 10);
}

function cents(row: any) {
  const n = Number(row.amount_cents || row.amount || 0);
  if (!Number.isFinite(n)) return 0;
  return n > 100000 ? n : n;
}

export async function GET() {
  try {
    const session = readDispatchSession();
    if (!session) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    const db = supabaseAdmin();
    if (!db) return NextResponse.json({ error: "Supabase is not configured" }, { status: 500 });

    const [{ data: drivers, error: dErr }, { data: bookings, error: bErr }] = await Promise.all([
      db.from("drivers").select("*").eq("active", true).order("name"),
      db.from("bookings").select("*, clients(full_name, phone, email)").not("status", "eq", "cancelled").order("ride_date", { ascending: true }),
    ]);
    if (dErr) return NextResponse.json({ error: dErr.message }, { status: 500 });
    if (bErr) return NextResponse.json({ error: bErr.message }, { status: 500 });

    const today = chicagoYmd();
    const weekStart = addDays(today, -6);
    const month = today.slice(0, 7);
    const year = today.slice(0, 4);
    const revenue = { week: 0, month: 0, year: 0, lifetime: 0 };
    (bookings || []).forEach((row: any) => {
      const amt = cents(row);
      const day = bookingDay(row);
      revenue.lifetime += amt;
      if (day >= weekStart && day <= today) revenue.week += amt;
      if (day.startsWith(month)) revenue.month += amt;
      if (day.startsWith(year)) revenue.year += amt;
    });

    const jobs = (bookings || []).map((row: any) => {
      const guest = row.clients || {};
      const total = cents(row);
      const driverPayCents = Math.round(total * 0.80);
      const pax = row.passengers || row.passenger_count || row.pax || "";
      return {
        bookingId: row.id,
        id: row.confirmation,
        leg: row.is_return ? "return" : "outbound",
        guestName: guest.full_name || "Guest",
        guestPhone: guest.phone || "",
        vehicle: row.vehicle,
        assignedDriverId: row.assigned_driver_id || "",
        chatEnabled: !!row.assigned_driver_id && rideChatEnabled() && rideChatBookingAllowed(String(row.id)),
        tripStatus: row.trip_status || row.status || "confirmed",
        confirmation: row.confirmation,
        amountCents: total,
        driverPayCents,
        city: row.city || "Houston",
        when: [row.ride_date, row.ride_time].filter(Boolean).join(" "),
        rideDate: row.ride_date || "",
        rideTime: row.ride_time || "",
        pickup: row.pickup,
        dropoff: row.dropoff,
        flight: row.flight_number || "",
        passengers: pax === 0 || pax ? String(pax) : "",
        notes: row.passenger_notes || row.notes || "",
      };
    });

    return NextResponse.json({ drivers: drivers || [], jobs, revenue }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Could not load board" }, { status: 500 });
  }
}
