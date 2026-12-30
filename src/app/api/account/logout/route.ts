import {hasReviewCookie, reviewLogout} from "@/lib/play-review";
import { NextResponse } from "next/server";
import { COOKIE } from "@/lib/session";

import {supabaseAdmin} from "@/lib/supabase";
import {revokeRidePush} from "@/lib/ride-notifications";

export async function POST() {
  if(hasReviewCookie())return reviewLogout();
  await revokeRidePush(supabaseAdmin(), "customer");
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
