import { createHmac, randomInt, timingSafeEqual } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export type ChatRole = "driver" | "customer" | "dispatcher" | "guest";

function digest(value: string): string {
  const secret = process.env.RIDE_CHAT_VERIFICATION_SECRET || "";
  if (secret.length < 32) throw new Error("Chat verification is not configured");
  return createHmac("sha256", secret).update("jl-chat-v1\0" + value).digest("hex");
}
export const verificationCookie = (role: ChatRole) => "jl_chat_verified_" + role;
export function verificationIdentity(role: ChatRole, user: string, session: string) {
  return { subject: digest("subject\0"+role+"\0"+user), session: digest("session\0"+session) };
}
type Identity = ReturnType<typeof verificationIdentity>;

export function codeDigest(id: Identity, code: string) {
  return digest("code\0"+id.subject+"\0"+id.session+"\0"+code);
}
export function makeVerificationToken(id: Identity) {
  const expiry = String(Date.now()+8*60*60*1000);
  return expiry+"."+digest("verified\0"+id.subject+"\0"+id.session+"\0"+expiry);
}
export function validVerificationToken(id: Identity, token: string) {
  const [expiry, sig, extra] = token.split(".");
  if (extra !== undefined || !/^\d{13}$/.test(expiry||"") || !/^[a-f0-9]{64}$/.test(sig||"")) return false;
  if (Number(expiry) <= Date.now()) return false;
  const expected = digest("verified\0"+id.subject+"\0"+id.session+"\0"+expiry);
  return timingSafeEqual(Buffer.from(sig,"hex"),Buffer.from(expected,"hex"));
}
export async function issueVerification(db: SupabaseClient, id: Identity) {
  const code = String(randomInt(0,1000000)).padStart(6,"0");
  const {data,error} = await db.rpc("ride_chat_issue_code",{
    p_subject:id.subject,p_session:id.session,p_code:codeDigest(id,code)
  });
  if(error) throw new Error("Verification storage unavailable");
  return data === true ? code : null;
}
export async function consumeVerification(db: SupabaseClient, id: Identity, code: string) {
  if(!/^\d{6}$/.test(code)) return false;
  const {data,error} = await db.rpc("ride_chat_verify_code",{
    p_subject:id.subject,p_session:id.session,p_code:codeDigest(id,code)
  });
  if(error) throw new Error("Verification storage unavailable");
  return data === true;
}
