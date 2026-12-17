import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** F-001: Google sends the user back here. Uninvited accounts are refused by the database. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const providerError = searchParams.get("error_description") ?? searchParams.get("error");

  if (providerError) {
    // Supabase reports the sign-up trigger's refusal as a database error.
    const reason = /database error|access not granted/i.test(providerError) ? "access" : "google";
    return NextResponse.redirect(`${origin}/login?error=${reason}`);
  }
  if (!code) return NextResponse.redirect(`${origin}/login?error=google`);

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(`${origin}/login?error=google`);

  await supabase.rpc("log_event", { p_action: "sign_in", p_details: { method: "google" } });
  return NextResponse.redirect(`${origin}/`);
}
