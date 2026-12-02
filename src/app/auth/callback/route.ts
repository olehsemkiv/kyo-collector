import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/auth/redirect";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const toLogin = (error: string) =>
    NextResponse.redirect(`${origin}/login?error=${error}`);

  // Auth hook відмовив (або інша помилка провайдера).
  if (searchParams.get("error") || searchParams.get("error_description")) {
    return toLogin("not_allowed");
  }

  const code = searchParams.get("code");
  if (!code) return toLogin("auth_failed");

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return toLogin("auth_failed");

  const { data: allowed, error: rpcError } = await supabase.rpc("is_allowed");
  if (rpcError || allowed !== true) {
    await supabase.auth.signOut();
    return toLogin("not_allowed");
  }

  return NextResponse.redirect(
    `${origin}${safeNextPath(searchParams.get("next"))}`,
  );
}
