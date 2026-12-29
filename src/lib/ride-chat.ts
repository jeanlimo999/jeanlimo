import { createHash, randomBytes } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export function rideChatEnabled() {
  const secret = process.env.RIDE_CHAT_VERIFICATION_SECRET || "";
  return process.env.RIDE_CHAT_ENABLED === "true" && secret.length >= 32 &&
    (process.env.RIDE_CHAT_LAUNCH_MODE === "live" ||
     (process.env.RIDE_CHAT_LAUNCH_MODE === "pilot" && uuidPattern.test(process.env.RIDE_CHAT_PILOT_BOOKING_ID || "")));
}

// Allow a single designated test booking without opening messaging for every trip.
export function rideChatBookingAllowed(bookingId: string) {
  return process.env.RIDE_CHAT_LAUNCH_MODE === "live" ||
    (process.env.RIDE_CHAT_LAUNCH_MODE === "pilot" && !!process.env.RIDE_CHAT_PILOT_BOOKING_ID &&
      bookingId === process.env.RIDE_CHAT_PILOT_BOOKING_ID);
}

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const guestTokenPattern = /^[A-Za-z0-9_-]{43}$/;

export function hashChatToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function isChatClosed(booking: { status?: string; trip_status?: string; ride_date?: string }) {
  const closed = new Set(["cancelled", "canceled", "dropped_off", "completed", "done", "no_show", "noshow"]);
  if (closed.has(String(booking.status || "").toLowerCase()) ||
      closed.has(String(booking.trip_status || "").toLowerCase())) return true;
  const date = Date.parse(String(booking.ride_date || "") + "T00:00:00Z");
  return Number.isFinite(date) && Date.now() >= date + 72 * 60 * 60 * 1000;
}

export async function issueGuestChatLink(db: SupabaseClient, bookingId: string, driverId: string) {
  if (!rideChatEnabled() || process.env.RIDE_CHAT_GUEST_SMS_ENABLED !== "true" || !rideChatBookingAllowed(bookingId)) return null;
  const token = randomBytes(32).toString("base64url");
  const { error } = await db.from("ride_chat_guest_links").insert({
    token_hash: hashChatToken(token),
    booking_id: bookingId,
    driver_id: driverId,
    expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  });
  if (error) {
    console.error("Could not create ride chat link", error.code);
    return null;
  }
  // Fragment keeps the bearer credential out of HTTP URLs and Referer headers.
  return "https://jeanlimo.com/ride-chat.html#guest=" + token;
}
