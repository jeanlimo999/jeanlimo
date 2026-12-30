import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase";
import { COOKIE } from "@/lib/session";
import { pushKeys, validPushEndpoint, validPushSubscription } from "@/lib/ride-notifications";
import webpush from "web-push";

export const REVIEW_EMAIL = "play-review@jeanlimo.com";
export const REVIEW_COOKIE = "jl_play_review";
const lifetime = 24 * 60 * 60;
const hash = (s:string) => createHash("sha256").update(s).digest("hex");
export const isReviewLogin = (email:unknown) => String(email||"").trim().toLowerCase()===REVIEW_EMAIL;
export function hasReviewCookie(){return !!cookies().get(REVIEW_COOKIE)?.value;}
export const reviewReply = (data:object,status=200) => NextResponse.json(data,{status,headers:{"Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff"}});
const fail=(error:string,status=400)=>reviewReply({error},status);
const clean=(v:unknown,max=2000)=>typeof v==="string"?v.trim().slice(0,max):"";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Message={id:string,sender:"customer"|"driver",kind:"text"|"location",body:string|null,lat:number|null,lng:number|null,created_at:string,read_at:string|null,nonce?:string};
type Ride={id:string,confirmation:string,ride_date:string,ride_time:string,pickup:string,dropoff:string,vehicle:string,driverName:string,assigned_driver_id:string,trip_status:string,status:string,flight_number:string,chatEnabled:boolean,review:true};
type Thread={accepted:boolean,blocked:boolean,messages:Message[],reports:{id:string,messageId:string,reason:string,createdAt:string}[]};
type Subscription={endpoint:string,keys:{p256dh:string,auth:string}};
type ReviewState={rides:Ride[],threads:Record<string,Thread>,subscriptions:Subscription[],requests:{confirmation:string,action:string,createdAt:string}[],profile:{full_name:string,email:string,phone:string,company:string},pushAt:number};
type ReviewRow={id:string,username:string,token_hash:string,revision:number,state:ReviewState,expires_at:string};
type Context={db:SupabaseClient,row:ReviewRow};
const dateFrom=(days:number)=>new Date(Date.now()+days*86400000).toISOString().slice(0,10);
const profile={full_name:"Google Play Review Guest",email:REVIEW_EMAIL,phone:"+1 713 555 0100",company:"Test account"};
const driverId=()=>randomUUID();
function message(sender:"customer"|"driver",body:string):Message{return {id:randomUUID(),sender,kind:"text",body,lat:null,lng:null,created_at:new Date().toISOString(),read_at:null}}
function thread():Thread{return {accepted:false,blocked:false,messages:[message("driver","Hello from your isolated test chauffeur. Your messages are saved in this test conversation only.")],reports:[]}}
function ride(days:number, status:string, driver:string):Ride{
 const id=randomUUID();
 return {id,confirmation:"REVIEW-"+id.slice(0,8).toUpperCase(),ride_date:dateFrom(days),ride_time:"10:00",pickup:"George Bush Intercontinental Airport, Houston, TX",dropoff:"Downtown Houston, TX",vehicle:"suv",driverName:"Test Chauffeur",assigned_driver_id:driver,trip_status:status,status:status==="completed"?"completed":"confirmed",flight_number:"REVIEW",chatEnabled:status!=="completed",review:true};
}
function initialState():ReviewState{
 const driver=driverId();const rides=[ride(0,"on_the_way",driver),ride(7,"confirmed",driver),ride(-7,"completed",driver)];
 return {rides,threads:{[rides[0].id]:thread(),[rides[1].id]:thread()},subscriptions:[],requests:[],profile:{...profile},pushAt:0};
}
function client(row:ReviewRow){return {...row.state.profile,id:row.id,review:true};}
export async function reviewLogin(password:unknown){
 const db=supabaseAdmin();if(!db)return fail("Review access unavailable.",503);
 if(typeof password!=="string"||password.length>128||password.length<12)return fail("Invalid review sign-in.",401);
 const {data:account,error}=await db.from("play_review_accounts").select("salt,password_hash,active").eq("username",REVIEW_EMAIL).maybeSingle();
 if(error||!account?.active)return fail("Review access unavailable.",503);
 let valid=false;
 try{valid=timingSafeEqual(scryptSync(password,account.salt,32),Buffer.from(account.password_hash,"hex"));}catch{}
 if(!valid)return fail("Invalid review sign-in.",401);
 const token=randomBytes(32).toString("base64url"), state=initialState();
 const expires_at=new Date(Date.now()+lifetime*1000).toISOString();
 // Remove expired review-only records, never operational records.
 await db.from("play_review_sessions").delete().lt("expires_at",new Date().toISOString());
 const {data:row,error:insert}=await db.from("play_review_sessions").insert({username:REVIEW_EMAIL,token_hash:hash(token),state,expires_at}).select("id,username,token_hash,state,revision,expires_at").single();
 if(insert||!row)return fail("Could not start isolated review session.",503);
 const res=reviewReply({ok:true,client:client(row as ReviewRow)});
 res.cookies.set(REVIEW_COOKIE,token,{httpOnly:true,sameSite:"strict",secure:process.env.NODE_ENV==="production",path:"/",maxAge:lifetime});
 res.cookies.set(COOKIE,"",{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:0});
 return res;
}
export async function reviewContext():Promise<Context|null>{
 const token=cookies().get(REVIEW_COOKIE)?.value||"";
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))return null;
 const db=supabaseAdmin();if(!db)return null;
 const {data:row,error}=await db.from("play_review_sessions").select("id,username,token_hash,state,revision,expires_at").eq("token_hash",hash(token)).gt("expires_at",new Date().toISOString()).maybeSingle();
 if(error||!row)return null;
 const {data:account,error:accountError}=await db.from("play_review_accounts").select("active").eq("username",row.username).maybeSingle();
 return !accountError&&account?.active?{db,row:row as ReviewRow}:null;
}
export async function reviewLogout(){
 const c=await reviewContext();if(c)await c.db.from("play_review_sessions").delete().eq("id",c.row.id).eq("token_hash",c.row.token_hash);
 const res=reviewReply({ok:true});
 res.cookies.set(REVIEW_COOKIE,"",{httpOnly:true,sameSite:"strict",secure:process.env.NODE_ENV==="production",path:"/",maxAge:0});
 return res;
}
async function persist(c:Context,state:ReviewState){
 const {data,error}=await c.db.from("play_review_sessions").update({state,revision:c.row.revision+1}).eq("id",c.row.id).eq("token_hash",c.row.token_hash).eq("revision",c.row.revision).gt("expires_at",new Date().toISOString()).select("id").maybeSingle();
 return !error&&!!data;
}
async function mutate(apply:(state:ReviewState,c:Context)=>{result?:Record<string,unknown>,error?:string,status?:number,push?:string}){
 for(let n=0;n<4;n++){
  const c=await reviewContext();if(!c)return fail("Review session expired. Sign in again.",401);
  const state=structuredClone(c.row.state);const r=apply(state,c);
  if(r.error)return fail(r.error,r.status||400);
  if(await persist(c,state)){
   let pushResult:Record<string,unknown>={};
   if(r.push)pushResult=await pushReview(state,r.push);
   return reviewReply({...r.result,...pushResult});
  }
 }
 return fail("The test session changed. Please try again.",409);
}
const closed=(r:Ride)=>["completed","cancelled"].includes(r.trip_status);
const find=(s:ReviewState,id:unknown)=>s.rides.find(r=>r.id===id);
export async function reviewMe(){const c=await reviewContext();return c?reviewReply({client:client(c.row),addresses:[]}):fail("Review session expired.",401)}
export async function reviewBookings(){
 const c=await reviewContext();if(!c)return fail("Review session expired.",401);
 return reviewReply({upcoming:c.row.state.rides.filter(r=>!closed(r)),history:c.row.state.rides.filter(closed)});
}
export async function reviewTrack(confirmation:string){
 const c=await reviewContext();if(!c)return fail("Review session expired.",401);
 const r=c.row.state.rides.find(b=>b.confirmation===confirmation);if(!r)return fail("Test reservation not found.",404);
 // This is an isolated chauffeur's synthetic location, not a real person's coordinates.
 const live=["on_the_way","on_location","onboard"].includes(r.trip_status);
 return reviewReply({live,tripStatus:r.trip_status,pickup:r.pickup,dropoff:r.dropoff,fresh:live,lat:live?29.9844:null,lng:live?-95.3414:null,review:true});
}
export async function reviewRequest(body:Record<string,unknown>){
 return mutate(s=>{
  const r=s.rides.find(b=>b.confirmation===body.confirmation);if(!r||closed(r))return {error:"Open test reservation not found.",status:404};
  if(body.action!=="change"&&body.action!=="cancel")return {error:"Invalid action."};
  if(s.requests.length>=100)return {error:"Test request limit reached. Sign out and back in.",status:429};
  if(body.action==="cancel"){r.status="cancelled";r.trip_status="cancelled";r.chatEnabled=false;}
  else{
   const d=clean(body.newDate,20),t=clean(body.newTime,10);
   if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!/^\d{2}:\d{2}$/.test(t))return {error:"Enter a valid date and time."};
   r.ride_date=d;r.ride_time=t;r.status="change_requested";r.trip_status="confirmed";
  }
  s.requests.push({confirmation:r.confirmation,action:String(body.action),createdAt:new Date().toISOString()});
  return {result:{ok:true,booking:r,message:"Test "+body.action+" request saved on the server. No dispatch, payment or refund was triggered."}};
 });
}
export async function reviewCheckout(body:Record<string,unknown>){
 return mutate(s=>{
  if(s.rides.length>=12)return {error:"Test booking limit reached; sign out and in again.",status:429};
  const d=clean(body.date,20),t=clean(body.time,10),pickup=clean(body.pickup,400),dropoff=clean(body.dropoff,400);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!/^\d{2}:\d{2}$/.test(t)||!pickup||!dropoff||!["sedan","suv","sprinter"].includes(String(body.vehicle)))return {error:"Enter test ride details."};
  const r={...ride(7,"confirmed",driverId()),ride_date:d,ride_time:t,pickup,dropoff,vehicle:String(body.vehicle),flight_number:clean(body.flightNumber,20)};
  s.rides.push(r);s.threads[r.id]=thread();
  return {result:{ok:true,review:true,booking:r,message:"Isolated test reservation created. No real ride or payment was made."}};
 });
}
export async function reviewChat(body:Record<string,unknown>){
 if(body.role!=="customer"||body.channel!=="guest"||!uuid.test(String(body.booking||"")))return fail("Review conversation not available.",403);
 const op=body.op;
 if(op==="send_code"||op==="verify_code")return fail("Use the dedicated review sign-in.",403);
 return mutate((s)=>{
  const r=find(s,body.booking), t=r?s.threads[r.id]:null;
  if(!r||!t)return {error:"Review conversation not available.",status:403};
  if(op==="list"){
   const now=new Date().toISOString();for(const m of t.messages)if(m.sender==="driver"&&!m.read_at)m.read_at=now;
   return {result:{booking:r.id,channel:"guest",viewer:"customer",otherName:r.driverName,confirmation:r.confirmation,tripStatus:r.trip_status,closed:closed(r),blocked:t.blocked,termsAccepted:t.accepted,messages:t.messages,review:true}};
  }
  if(op==="accept_terms"){if(closed(r)||t.blocked)return {error:"Conversation closed.",status:409};t.accepted=true;return {result:{ok:true}}}
  if(op==="block"){for(const ride of s.rides)if(ride.assigned_driver_id===r.assigned_driver_id&&s.threads[ride.id])s.threads[ride.id].blocked=true;return {result:{ok:true}}}
  if(op==="report"){
   const reason=clean(body.reason,40),mid=clean(body.messageId,36);
   if(!["harassment","threats","sexual","spam","privacy","other"].includes(reason)||mid&&!t.messages.some(m=>m.id===mid&&m.sender==="driver"))return {error:"Choose a valid report reason."};
   if(t.reports.length>=100)return {error:"Report limit reached.",status:429};
   if(!t.reports.some(report=>report.messageId===mid))t.reports.push({id:randomUUID(),messageId:mid,reason,createdAt:new Date().toISOString()});
   return {result:{ok:true}};
  }
  if(closed(r)||t.blocked||!t.accepted)return {error:"Accept the messaging rules and use an open, unblocked test conversation.",status:409};
  if(op==="test_driver_reply"){
   if(t.messages.length>=195)return {error:"Test conversation limit reached.",status:429};
   if(Date.now()-s.pushAt<3000)return {error:"Please wait three seconds before sending another test reply.",status:429};
   s.pushAt=Date.now();t.messages.push(message("driver","Test chauffeur update: I am approaching the pickup point."));
   return {result:{ok:true},push:r.id};
  }
  if(op==="send"){
   const nonce=clean(body.nonce,36);if(!uuid.test(nonce))return {error:"Invalid message."};
   if(t.messages.some(m=>m.nonce===nonce))return {result:{ok:true}};
   if(t.messages.length>=195)return {error:"Test conversation limit reached.",status:429};
   const m=message("customer","");m.nonce=nonce;
   if(body.kind==="text"){const txt=clean(body.text);if(!txt)return {error:"Enter a message."};m.body=txt;}
   else if(body.kind==="location"){
    if(typeof body.lat!=="number"||typeof body.lng!=="number"||!Number.isFinite(body.lat)||!Number.isFinite(body.lng)||Math.abs(body.lat)>90||Math.abs(body.lng)>180)return {error:"Invalid location."};
    m.kind="location";m.body=null;m.lat=body.lat;m.lng=body.lng;
   }else return {error:"Invalid message type."};
   t.messages.push(m);m.read_at=new Date().toISOString();
   t.messages.push(message("driver","Test chauffeur received your "+(m.kind==="text"?"message.":"location.")+" This reply was stored on the server."));
   const canPush=Date.now()-s.pushAt>=3000;if(canPush)s.pushAt=Date.now();
   return {result:{ok:true},push:canPush?r.id:undefined};
  }
  return {error:"Invalid review action."};
 });
}
async function pushReview(s:ReviewState,booking:string){
 const keys=pushKeys();if(!keys)return {pushDelivered:0,pushAvailable:false};
 const subs=s.subscriptions.filter(validPushSubscription);
 const payload=JSON.stringify({role:"customer",channel:"guest",booking});
 const results=await Promise.allSettled(subs.map(sub=>webpush.sendNotification(sub,payload,{TTL:600,urgency:"high",timeout:3000,vapidDetails:{subject:"mailto:info@jeanlimo.com",...keys}})));
 return {pushAvailable:true,pushDelivered:results.filter(x=>x.status==="fulfilled").length};
}
export async function reviewNotifications(body:Record<string,unknown>){
 if(body.role!=="customer")return fail("Review notifications are limited to the test customer.",403);
 const c=await reviewContext();if(!c)return fail("Review session expired.",401);
 const keys=pushKeys();
 if(body.op==="status"){
  const s=c.row.state,rooms:Record<string,number>={};
  for(const r of s.rides){const t=s.threads[r.id];if(t&&!closed(r)&&!t.blocked)rooms[r.id+":guest"]=t.messages.filter(m=>m.sender==="driver"&&!m.read_at).length;}
  return reviewReply({enabled:true,rooms,publicKey:keys?.publicKey||null,subscribed:s.subscriptions.some(sub=>sub.endpoint===body.endpoint)});
 }
 if(body.op==="subscribe"&&keys&&validPushSubscription(body.subscription)){
  const sub=body.subscription;
  return mutate(s=>{s.subscriptions=s.subscriptions.filter(x=>x.endpoint!==sub.endpoint);if(s.subscriptions.length>=3)return {error:"Too many test devices.",status:429};s.subscriptions.push(sub);return {result:{ok:true}};});
 }
 if(body.op==="unsubscribe"&&validPushEndpoint(body.endpoint))return mutate(s=>{s.subscriptions=s.subscriptions.filter(x=>x.endpoint!==body.endpoint);return {result:{ok:true}}});
 return fail("Invalid review notification action.");
}
