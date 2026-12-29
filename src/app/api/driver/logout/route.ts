import { NextResponse } from "next/server";
import { DRIVER_COOKIE, sessionCookieOptions } from "@/lib/session";

import {supabaseAdmin} from "@/lib/supabase";
import {revokeRidePush} from "@/lib/ride-notifications";

export async function POST() {
  await revokeRidePush(supabaseAdmin(), "driver");
  const res = NextResponse.json({ ok: true });
  res.cookies.set(DRIVER_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  return res;
}
