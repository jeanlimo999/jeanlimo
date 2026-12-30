import {hasReviewCookie, reviewNotifications} from "@/lib/play-review";
import {NextRequest, NextResponse} from "next/server";
import {supabaseAdmin} from "@/lib/supabase";
import {rideChatEnabled} from "@/lib/ride-chat";
import {isPushRole,notificationIdentity,mayUsePush,pushKeys,validPushEndpoint,validPushSubscription} from "@/lib/ride-notifications";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff"}});
export async function POST(req:NextRequest){
  if(!req.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return reply({error:"JSON required"},415);
  const origin=req.headers.get("origin");
  if(origin&&origin!==req.nextUrl.origin)return reply({error:"Not authorized"},403);
  const raw=await req.text();if(raw.length>7000)return reply({error:"Request too large"},413);
  let body:Record<string,unknown>;
  try{body=JSON.parse(raw);if(!body||typeof body!=="object"||Array.isArray(body))throw new Error();}catch{return reply({error:"Invalid request"},400);}
  if(hasReviewCookie())return reviewNotifications(body);
  if(!isPushRole(body.role))return reply({error:"Invalid role"},400);
  const db=supabaseAdmin();if(!db)return reply({error:"Notifications temporarily unavailable"},503);
  const who=await notificationIdentity(db,body.role);
  if(!who)return reply({error:"Sign in first"},401);
  const op=body.op;
  if(op==="unsubscribe"){
    if(!validPushEndpoint(body.endpoint))return reply({error:"Invalid subscription"},400);
    const {error}=await db.from("ride_chat_push_subscriptions").delete().eq("endpoint",body.endpoint).eq("role",who.role).eq("subject",who.subject);
    return error?reply({error:"Could not disable notifications"},503):reply({ok:true});
  }
  const eligible=await mayUsePush(db,who);
  if(!eligible)return op==="status"?reply({enabled:false,rooms:{},subscribed:false}):reply({error:"Notifications not available for this account yet"},403);
  const keys=pushKeys();
  if(op==="status"){
    const pilot=process.env.RIDE_CHAT_LAUNCH_MODE==="pilot"?process.env.RIDE_CHAT_PILOT_BOOKING_ID:null;
    const {data,error}=await db.rpc("ride_chat_unread_counts",{p_role:who.role,p_subject:who.subject,p_pilot:pilot});
    if(error)return reply({error:"Could not load unread messages"},503);
    const rooms:Record<string,number>={};
    for(const row of data||[])rooms[row.booking_id+":"+row.channel]=Math.min(99,Number(row.unread)||0);
    let subscribed=false;
    if(validPushEndpoint(body.endpoint)){
      const {data:sub,error:subError}=await db.from("ride_chat_push_subscriptions").select("id").eq("endpoint",body.endpoint).eq("role",who.role).eq("subject",who.subject).eq("session_hash",who.sessionHash).gt("expires_at",new Date().toISOString()).maybeSingle();
      subscribed=!subError&&!!sub;
    }
    return reply({enabled:rideChatEnabled(),rooms,publicKey:keys?.publicKey||null,subscribed});
  }
  if(op!=="subscribe"||!validPushSubscription(body.subscription))return reply({error:"Invalid subscription"},400);
  if(!keys)return reply({error:"Push notifications not configured"},503);
  const sub=body.subscription;
  // Do not let a different signed-in identity replace an active subscription.
  const {data:existing,error:lookupError}=await db.from("ride_chat_push_subscriptions").select("id,subject,expires_at").eq("endpoint",sub.endpoint).eq("role",who.role).maybeSingle();
  if(lookupError)return reply({error:"Could not enable notifications"},503);
  if(existing&&existing.subject!==who.subject&&Date.parse(existing.expires_at)>Date.now())return reply({error:"Sign out of the previous account on this device first"},409);
  if(!existing||existing.subject!==who.subject){
    const {count,error:countError}=await db.from("ride_chat_push_subscriptions").select("id",{count:"exact",head:true}).eq("role",who.role).eq("subject",who.subject).gt("expires_at",new Date().toISOString());
    if(countError)return reply({error:"Could not enable notifications"},503);
    if((count||0)>=10)return reply({error:"Too many devices. Disable notifications on another device first"},429);
  }
  // Replace only this browser endpoint/role. Expire access when the signed login does.
  const {error}=await db.from("ride_chat_push_subscriptions").upsert({endpoint:sub.endpoint,role:who.role,subject:who.subject,session_hash:who.sessionHash,p256dh:sub.keys.p256dh,auth:sub.keys.auth,expires_at:who.expiresAt,updated_at:new Date().toISOString()},{onConflict:"endpoint,role"});
  return error?reply({error:"Could not enable notifications"},503):reply({ok:true});
}
