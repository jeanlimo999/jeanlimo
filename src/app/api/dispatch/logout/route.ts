import { NextResponse } from "next/server";
import { DISPATCH_COOKIE } from "@/lib/session";

import {supabaseAdmin} from "@/lib/supabase";
import {revokeRidePush} from "@/lib/ride-notifications";

export async function POST() {
  await revokeRidePush(supabaseAdmin(), "dispatcher");
  const res = NextResponse.json({ ok: true });
  res.cookies.set(DISPATCH_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
