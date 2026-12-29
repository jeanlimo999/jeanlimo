import { NextRequest, NextResponse } from "next/server";
import { readSession, readDriverSession, readDispatchSession, COOKIE, DRIVER_COOKIE, DISPATCH_COOKIE } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";
import { guestTokenPattern, hashChatToken, isChatClosed, rideChatEnabled, rideChatBookingAllowed, uuidPattern } from "@/lib/ride-chat";

import { verificationCookie, verificationIdentity, validVerificationToken, makeVerificationToken, issueVerification, consumeVerification } from "@/lib/ride-chat-verification";
import type { ChatRole } from "@/lib/ride-chat-verification";
import { deliverVerification } from "@/lib/ride-chat-delivery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };
const reply = (data: object, status = 200) => NextResponse.json(data, { status, headers });
const fail = (error: string, status: number) => reply({ error }, status);
const clean = (v: unknown) => typeof v === "string" ? v.trim() : "";
const deny = () => fail("This conversation is not available to you.", 403);
type Sender = "customer" | "driver" | "dispatcher";
type Channel = "guest" | "dispatch";

export async function GET() {
  const active = rideChatEnabled();
  // A pilot is visible only as a boolean readiness signal; never expose booking IDs.
  const pilotConfigured = process.env.RIDE_CHAT_ENABLED === "true" && process.env.RIDE_CHAT_LAUNCH_MODE === "pilot" && uuidPattern.test(process.env.RIDE_CHAT_PILOT_BOOKING_ID || "");
  return reply({ enabled: active && process.env.RIDE_CHAT_LAUNCH_MODE === "live", pilot: active && process.env.RIDE_CHAT_LAUNCH_MODE === "pilot", pilotConfigured });
}

export async function POST(req: NextRequest) {
  if (!rideChatEnabled()) return fail("Ride messaging is not enabled yet.", 503);
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
    return fail("JSON required.", 415);
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return deny();
  const raw = await req.text();
  if (raw.length > 12000) return fail("Message is too large.", 413);
  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    body = parsed;
  } catch { return fail("Invalid request.", 400); }

  const op = clean(body.op);
  if (!["list","send","send_code","verify_code"].includes(op)) return fail("Invalid action.", 400);
  const db = supabaseAdmin();
  if (!db) return fail("Messaging is temporarily unavailable.", 503);

  const role = clean(body.role);
  let bookingId = clean(body.booking);
  let channel: Channel = clean(body.channel) === "dispatch" ? "dispatch" : "guest";
  let sender: Sender;
  let viewerId = "";
  let guestDriverId = "";
  let dispatcherEmail = "";

  if (role === "guest") {
    const token = clean(body.token);
    if (!guestTokenPattern.test(token)) return deny();
    const { data: link, error } = await db.from("ride_chat_guest_links")
      .select("booking_id,driver_id,expires_at")
      .eq("token_hash", hashChatToken(token)).maybeSingle();
    if (error) return fail("Messaging is temporarily unavailable.", 503);
    if (!link || Date.parse(link.expires_at) <= Date.now()) return deny();
    bookingId = link.booking_id;
    guestDriverId = link.driver_id;
    channel = "guest";
    sender = "customer";
  } else if (role === "customer") {
    const session = readSession();
    if (!session) return fail("Open My Reservations and sign in first.", 401);
    if (channel !== "guest") return deny();
    viewerId = session.clientId;
    sender = "customer";
  } else if (role === "driver") {
    const session = readDriverSession();
    if (!session) return fail("Open the driver app and sign in first.", 401);
    viewerId = session.driverId;
    sender = "driver";
  } else if (role === "dispatcher") {
    const session = readDispatchSession();
    if (!session) return fail("Open Dispatch and sign in first.", 401);
    if (channel !== "dispatch") return deny();
    const email = session.email.trim().toLowerCase();
    dispatcherEmail = email;
    const { data: account, error } = await db.from("dispatch_users")
      .select("name,active").eq("email", email).maybeSingle();
    if (error) return fail("Messaging is temporarily unavailable.", 503);
    const envAccount = [
      [process.env.DISPATCH_EMAIL, process.env.DISPATCH_PASSWORD],
      [process.env.DISPATCH_EMAIL_2, process.env.DISPATCH_PASSWORD_2],
    ].some(([e, p]) => !!p && e?.trim().toLowerCase() === email);
    if (!(account?.active || (!account && envAccount))) return deny();
    sender = "dispatcher";
  } else return deny();

  if (!uuidPattern.test(bookingId)) return fail("Invalid reservation.", 400);
  if (!rideChatBookingAllowed(bookingId)) return fail("Messaging is not available for this reservation yet.", 403);
  const { data: booking, error: bookingError } = await db.from("bookings")
    .select("id,confirmation,client_id,assigned_driver_id,status,trip_status,ride_date,clients(full_name,phone,email)")
    .eq("id", bookingId).maybeSingle();
  if (bookingError) return fail("Messaging is temporarily unavailable.", 503);
  if (!booking?.assigned_driver_id) return deny();
  const driverId = String(booking.assigned_driver_id);
  if (role === "guest" && guestDriverId !== driverId) return deny();
  if (role === "customer" && viewerId !== booking.client_id) return deny();
  if (role === "driver" && viewerId !== driverId) return deny();

  const { data: driver, error: driverError } = await db.from("drivers")
    .select("name,active,phone,email").eq("id", driverId).maybeSingle();
  if (driverError) return fail("Messaging is temporarily unavailable.", 503);
  if (!driver?.active) return deny();
  const closed = isChatClosed(booking);
  if (role === "guest" && closed) return deny();

  const rawClient = booking.clients;
  const client = Array.isArray(rawClient) ? rawClient[0] : rawClient;
  // Existing login authorizes trip ownership, but is not sufficient for private chat.
  // Step-up verification is bound to the original signed session, never to an entered phone.
  if (role !== "guest") {
    const verifiedRole = role as ChatRole;
    const sessionName = role === "driver" ? DRIVER_COOKIE : role === "customer" ? COOKIE : DISPATCH_COOKIE;
    const loginToken = req.cookies.get(sessionName)?.value;
    if (!loginToken) return fail("Sign in again to use ride messaging.", 401);
    const subject = role === "dispatcher" ? dispatcherEmail : viewerId;
    const id = verificationIdentity(verifiedRole, subject, loginToken);
    const cookie = verificationCookie(verifiedRole);
    const isVerified = validVerificationToken(id, req.cookies.get(cookie)?.value || "");
    if (op === "send_code") {
      if (isVerified) return reply({verified:true});
      const method = role === "dispatcher" || body.delivery === "email" ? "email" : "sms";
      const destination = role === "dispatcher" ? dispatcherEmail : String(
        method === "email" ? (role === "driver" ? driver.email || "" : client?.email || "") :
        (role === "driver" ? driver.phone || "" : client?.phone || "")
      ).trim();
      if (!destination || (method === "email" && !destination.includes("@"))) return fail("That delivery method is unavailable for your account. Choose the other method or contact Jean Limo.", 409);
      try {
        const code = await issueVerification(db,id);
        if (!code) return fail("Please wait at least 60 seconds between requests. Up to five codes per hour, whether by text or email.",429);
        if (!await deliverVerification(verifiedRole,destination,code,method))
          return fail("We could not deliver the code. Please wait a minute or contact Jean Limo.",503);
        return reply({sent:true,delivery:method});
      } catch { return fail("Verification is temporarily unavailable.",503); }
    }
    if (op === "verify_code") {
      if(isVerified) return reply({verified:true});
      try {
        if(!await consumeVerification(db,id,clean(body.code))) return fail("Invalid or expired code. Try again or request a new one.",400);
        const response = reply({verified:true});
        response.cookies.set(cookie,makeVerificationToken(id),{httpOnly:true,sameSite:"strict",secure:process.env.NODE_ENV==="production",path:"/api/ride-chat",maxAge:8*60*60});
        return response;
      } catch { return fail("Verification is temporarily unavailable.",503); }
    }
    if (!isVerified) return fail("Verify your account before opening private messages.",428);
  } else if (op !== "list" && op !== "send") return deny();

  const otherName = sender === "driver" ?
    (channel === "dispatch" ? "Dispatch" : client?.full_name || "Guest") : driver.name || "Chauffeur";
  const context = { booking: bookingId, channel, viewer: sender, otherName,
    confirmation: booking.confirmation, tripStatus: booking.trip_status, closed };

  const scope = { booking_id: bookingId, driver_id: driverId, channel };

  if (op === "send") {
    if (closed) return fail("This trip's conversation is closed.", 409);
    const nonce = clean(body.nonce);
    if (!uuidPattern.test(nonce)) return fail("Invalid message identifier.", 400);
    const kind = clean(body.kind);
    let payload: {kind:string;body:string|null;lat:number|null;lng:number|null};
    if (kind === "text") {
      const text = clean(body.text);
      if (!text || text.length > 2000) return fail("Enter up to 2,000 characters.", 400);
      payload = {kind, body: text, lat: null, lng: null};
    } else if (kind === "location") {
      const { lat, lng } = body;
      if (typeof lat !== "number" || typeof lng !== "number" ||
          !Number.isFinite(lat) || !Number.isFinite(lng) ||
          lat < -90 || lat > 90 || lng < -180 || lng > 180)
        return fail("Invalid location.", 400);
      payload = {kind, body: null, lat, lng};
    } else return fail("Unsupported message type.", 400);
    const { error } = await db.from("ride_chat_messages").insert({
      ...scope, sender, client_nonce: nonce, ...payload
    });
    if (error && error.code !== "23505") {
      console.error("Ride chat insert failed", error.code);
      return fail("Message could not be sent. Try again.", 503);
    }
    return reply({ ok: true });
  }

  const { data, error } = await db.from("ride_chat_messages")
    .select("id,sender,kind,body,lat,lng,created_at,read_at")
    .match(scope).order("created_at", {ascending:false}).order("id", {ascending:false}).limit(200);
  if (error) return fail("Could not load conversation.", 503);
  const messages = (data || []).reverse();
  const unread = messages.filter(m => m.sender !== sender && !m.read_at).map(m => m.id);
  // Mark only messages returned to this participant, not unrelated messages.
  if (unread.length) {
    const { error: readError } = await db.from("ride_chat_messages")
      .update({read_at:new Date().toISOString()}).match(scope)
      .neq("sender", sender).is("read_at", null).in("id", unread);
    if (readError) console.error("Ride chat receipt failed", readError.code);
  }
  return reply({ ...context, messages });
}
