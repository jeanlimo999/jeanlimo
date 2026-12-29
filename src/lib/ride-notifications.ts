import {createHash} from "crypto";
import type {SupabaseClient} from "@supabase/supabase-js";
import {readSession, readDriverSession, readDispatchSession, COOKIE, DRIVER_COOKIE, DISPATCH_COOKIE} from "@/lib/session";
import {cookies} from "next/headers";
import {rideChatEnabled, rideChatBookingAllowed, isChatClosed, uuidPattern} from "@/lib/ride-chat";
import webpush from "web-push";

export type PushRole = "customer" | "driver" | "dispatcher";
export type PushIdentity = { role: PushRole; subject: string; sessionHash: string; expiresAt: string };
export type ChatChannel = "guest"|"dispatch";
export const sessionHash = (token:string) => createHash("sha256").update(token).digest("hex");
export const roleCookie = (role:PushRole) => role==="customer"?COOKIE:role==="driver"?DRIVER_COOKIE:DISPATCH_COOKIE;
export const isPushRole = (role:unknown):role is PushRole => role==="customer"||role==="driver"||role==="dispatcher";
export const pushKeys = () => {
  const publicKey=process.env.RIDE_PUSH_PUBLIC_KEY||"", privateKey=process.env.RIDE_PUSH_PRIVATE_KEY||"";
  return /^[A-Za-z0-9_-]{87}$/.test(publicKey)&&/^[A-Za-z0-9_-]{43}$/.test(privateKey) ? {publicKey,privateKey} : null;
};

function envDispatchActive(email:string) {
  return [[process.env.DISPATCH_EMAIL,process.env.DISPATCH_PASSWORD],[process.env.DISPATCH_EMAIL_2,process.env.DISPATCH_PASSWORD_2]]
    .some(([e,p])=>!!p&&e?.trim().toLowerCase()===email);
}
async function isDispatchActive(db:SupabaseClient,email:string) {
  const {data,error}=await db.from("dispatch_users").select("active").eq("email",email).maybeSingle();
  return !error && (!!data?.active || (!data&&envDispatchActive(email)));
}
export async function notificationIdentity(db:SupabaseClient,role:PushRole):Promise<PushIdentity|null>{
  if(process.env.NODE_ENV==="production"&&(process.env.SESSION_SECRET||process.env.STRIPE_SECRET_KEY||"").length<32)return null;
  const token=cookies().get(roleCookie(role))?.value;
  if(!token)return null;
  let subject="", exp=0;
  if(role==="customer"){
    const s=readSession();if(!s)return null;subject=s.clientId;exp=s.exp;
  }else if(role==="driver"){
    const s=readDriverSession();if(!s)return null;
    const {data,error}=await db.from("drivers").select("active").eq("id",s.driverId).maybeSingle();
    if(error||!data?.active)return null;subject=s.driverId;exp=s.exp;
  }else{
    const s=readDispatchSession();if(!s)return null;subject=s.email.trim().toLowerCase();exp=s.exp;
    if(!(await isDispatchActive(db,subject)))return null;
  }
  return subject&&Number.isFinite(exp)&&exp>Date.now()?{role,subject,sessionHash:sessionHash(token),expiresAt:new Date(exp).toISOString()}:null;
}

export async function mayUsePush(db:SupabaseClient,identity:PushIdentity) {
  if(!rideChatEnabled())return false;
  if(process.env.RIDE_CHAT_LAUNCH_MODE==="live")return true;
  const bookingId=process.env.RIDE_CHAT_PILOT_BOOKING_ID||"";
  if(!uuidPattern.test(bookingId)||!rideChatBookingAllowed(bookingId))return false;
  const {data:b,error}=await db.from("bookings").select("id,client_id,assigned_driver_id,status,trip_status,ride_date").eq("id",bookingId).maybeSingle();
  if(error||!b?.assigned_driver_id||isChatClosed(b))return false;
  return identity.role==="dispatcher"||(identity.role==="customer"?b.client_id===identity.subject:b.assigned_driver_id===identity.subject);
}

// Browser-generated HTTPS push endpoints only. Never allow arbitrary destinations.
export function validPushEndpoint(endpoint:unknown):endpoint is string {
  if(typeof endpoint!=="string"||endpoint.length>2048)return false;
  try{
    const u=new URL(endpoint);
    const host=u.hostname.toLowerCase();
    return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.length>1&&
      (host==="fcm.googleapis.com"||host==="updates.push.services.mozilla.com"||host==="web.push.apple.com"||
      host.endsWith(".push.apple.com")||host==="notify.windows.com"||host.endsWith(".notify.windows.com"));
  }catch{return false;}
}
export function validPushSubscription(value:unknown):value is {endpoint:string;keys:{p256dh:string;auth:string}} {
  if(!value||typeof value!=="object")return false;
  const v=value as {endpoint?:unknown;keys?:{p256dh?:unknown;auth?:unknown}};
  return validPushEndpoint(v.endpoint)&&typeof v.keys?.p256dh==="string"&&typeof v.keys?.auth==="string"&&
    /^[A-Za-z0-9_-]{87}$/.test(v.keys.p256dh)&&/^[A-Za-z0-9_-]{22}$/.test(v.keys.auth)&&Buffer.from(v.keys.p256dh,"base64url").length===65&&Buffer.from(v.keys.p256dh,"base64url")[0]===4&&Buffer.from(v.keys.auth,"base64url").length===16;
}
export function recipientRole(sender:PushRole,channel:ChatChannel):PushRole {
  return sender==="driver"?(channel==="guest"?"customer":"dispatcher"):"driver";
}
export async function sendRidePush(db:SupabaseClient, booking:{id:string;client_id:string;assigned_driver_id:string;status?:string;trip_status?:string;ride_date?:string}, sender:PushRole, channel:ChatChannel) {
  const keys=pushKeys();
  if(!keys||!rideChatEnabled()||!rideChatBookingAllowed(booking.id)||isChatClosed(booking))return;
  const role=recipientRole(sender,channel);
  const subject=role==="driver"?booking.assigned_driver_id:role==="customer"?booking.client_id:null;
  // Never send to an obsolete assignment, even if it changed immediately after insertion.
  const {data:current,error:bookingError}=await db.from("bookings").select("id,client_id,assigned_driver_id,status,trip_status,ride_date").eq("id",booking.id).maybeSingle();
  if(bookingError||!current||current.assigned_driver_id!==booking.assigned_driver_id||current.client_id!==booking.client_id||isChatClosed(current))return;
  const {data:driver,error:driverError}=await db.from("drivers").select("active").eq("id",current.assigned_driver_id).maybeSingle();
  if(driverError||!driver?.active)return;
  let query=db.from("ride_chat_push_subscriptions").select("id,endpoint,p256dh,auth,subject,session_hash").eq("role",role).gt("expires_at",new Date().toISOString()).order("updated_at",{ascending:false}).limit(20);
  if(subject)query=query.eq("subject",subject);
  const {data,error}=await query;
  if(error)return;
  const payload=JSON.stringify({role,channel,booking:booking.id});
  await Promise.allSettled((data||[]).map(async sub=>{
    if(role==="dispatcher"&&!await isDispatchActive(db,sub.subject))return;
    if(!validPushSubscription({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth}}))return;
    try{
      await webpush.sendNotification({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth}},payload,{
        TTL:1800,urgency:"high",timeout:3000,vapidDetails:{subject:"mailto:info@jeanlimo.com",...keys}
      });
    }catch(err){
      const status=(err as {statusCode?:number})?.statusCode;
      if(status===404||status===410)await db.from("ride_chat_push_subscriptions").delete().eq("id",sub.id).eq("session_hash",sub.session_hash);
      else console.warn("Ride push delivery unavailable",typeof status==="number"?status:"network");
    }
  }));
}
export async function revokeRidePush(db:SupabaseClient|null,role:PushRole){
  const token=cookies().get(roleCookie(role))?.value;
  if(!db||!token)return;
  try{await db.from("ride_chat_push_subscriptions").delete().eq("role",role).eq("session_hash",sessionHash(token));}catch{}
}
