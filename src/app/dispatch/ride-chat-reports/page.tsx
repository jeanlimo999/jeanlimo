import { createHash } from "crypto";
import { revalidatePath } from "next/cache";
import { readDispatchSession } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase";
export const dynamic = "force-dynamic";
export const metadata = {robots:{index:false,follow:false},title:"Ride messaging safety reports"};
async function authorizedDispatch(){
 const session=readDispatchSession(), db=supabaseAdmin();
 if(!session||!db||(process.env.NODE_ENV==="production"&&(process.env.SESSION_SECRET||process.env.STRIPE_SECRET_KEY||"").length<32))return null;
 const email=session.email.trim().toLowerCase();
 const {data:account,error}=await db.from("dispatch_users").select("active").eq("email",email).maybeSingle();
 const envAccount=[[process.env.DISPATCH_EMAIL,process.env.DISPATCH_PASSWORD],[process.env.DISPATCH_EMAIL_2,process.env.DISPATCH_PASSWORD_2]].some(([e,p])=>!!p&&e?.trim().toLowerCase()===email);
 if(error||!(account?.active||(!account&&envAccount)))return null;
 return db;
}

async function moderate(form:FormData){
 "use server";
 const db=await authorizedDispatch();
 if(!db)throw new Error("Dispatch access required");
 const id=String(form.get("report")||""), action=String(form.get("action")||"");
 if(!/^[0-9a-f-]{36}$/i.test(id)||!["reviewed","blocked"].includes(action))throw new Error("Invalid moderation request");
 const {data:r,error}=await db.from("ride_chat_reports").select("id,booking_id,driver_id,channel,reviewed_at").eq("id",id).maybeSingle();
 if(error||!r)throw new Error("Report unavailable");
 if(action==="blocked"){
  const {data:b,error:bookingError}=await db.from("bookings").select("client_id,assigned_driver_id").eq("id",r.booking_id).maybeSingle();
  if(bookingError||!b)throw new Error("Booking unavailable");
  const peer=r.channel==="guest"?"customer:"+createHash("sha256").update(String(b.client_id)).digest("hex"):"dispatch";
  const {error:blockError}=await db.from("ride_chat_blocks").upsert({driver_id:r.driver_id,peer,client_id:r.channel==="guest"?b.client_id:null,blocked_by:"dispatcher"},{onConflict:"driver_id,peer",ignoreDuplicates:true});
  if(blockError)throw new Error("Could not block the conversation");
 }
 const {error:reviewError}=await db.from("ride_chat_reports").update({reviewed_at:new Date().toISOString(),moderation_action:action}).eq("id",id);
 if(reviewError)throw new Error("Could not record moderation decision");
 revalidatePath("/dispatch/ride-chat-reports");
}
export default async function RideChatReports(){
 const db=await authorizedDispatch();
 if(!db)return <main className="p-8"><p>Sign in to authorized dispatch first.</p><a href="/dispatch" className="underline">Open dispatch</a></main>;

 const {data:reports,error:reportError}=await db.from("ride_chat_reports").select("id,booking_id,driver_id,channel,reporter,reason,message_id,created_at,reviewed_at,moderation_action").order("created_at",{ascending:false}).limit(100);
 const messageIds=(reports||[]).map(r=>r.message_id).filter(Boolean);
 const {data:messages}=messageIds.length?await db.from("ride_chat_messages").select("id,sender,kind,body").in("id",messageIds):{data:[]};
 const lookup=new Map((messages||[]).map(m=>[m.id,m]));
 return <main className="min-h-screen bg-zinc-950 text-white p-5"><section className="mx-auto max-w-3xl space-y-4"><a href="/dispatch" className="text-yellow-400 underline">Back to dispatch</a><h1 className="text-2xl font-semibold">Ride messaging safety reports</h1><p className="text-sm text-zinc-400">Review reports promptly, investigate the reservation, and contact the reporter or take appropriate action. Do not forward private messages.</p>
 {reportError?<p>Reports could not be loaded.</p>:!reports?.length?<p>No reports received.</p>:reports.map(r=><article key={r.id} className="rounded-xl border border-white/10 p-4 space-y-2"><h2 className="font-semibold">{r.reason} · {r.channel} channel</h2><p className="text-xs text-zinc-400">{new Date(r.created_at).toLocaleString("en-US",{timeZone:"America/Chicago"})} · Reporter: {r.reporter}</p><p className="text-xs break-all">Report: {r.id}<br/>Booking: {r.booking_id}<br/>Driver: {r.driver_id}</p>{r.message_id&&<p className="whitespace-pre-wrap break-words rounded-lg bg-zinc-800 p-3">{lookup.get(r.message_id)?.body||"Location message or unavailable content"}</p>}{r.reviewed_at?<p className="text-sm text-emerald-400">Moderation action: {r.moderation_action}</p>:<form action={moderate} className="flex flex-wrap gap-2"><input type="hidden" name="report" value={r.id}/><button name="action" value="reviewed" className="rounded-lg border border-white/20 p-2 text-sm">Mark reviewed</button><button name="action" value="blocked" className="rounded-lg border border-red-500/40 p-2 text-sm text-red-300">Block messaging between participants</button></form>}</article>)}
 </section></main>;
}