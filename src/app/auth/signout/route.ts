import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

async function signOutAndRedirect(request: NextRequest, error?: string) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  const target = new URL("/login", request.nextUrl.origin);
  if (error) target.searchParams.set("error", error);
  return NextResponse.redirect(target, 303);
}

export async function POST(request: NextRequest) {
  return signOutAndRedirect(request);
}

// GET виходить лише для примусового виходу з DAL (захист від logout-CSRF).
export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get("error") === "not_allowed") {
    return signOutAndRedirect(request, "not_allowed");
  }
  return NextResponse.redirect(new URL("/", request.nextUrl.origin), 303);
}
