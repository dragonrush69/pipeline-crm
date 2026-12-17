"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

/** F-001: start Google sign-in. */
export async function signInWithGoogle() {
  const supabase = await createClient();
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? (await headers()).get("origin") ?? "";
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback` },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

/** Local/CI only: sign in as a seeded test user. Refuses unless ENABLE_TEST_LOGIN is "true". */
export async function signInForTesting(formData: FormData) {
  if (process.env.ENABLE_TEST_LOGIN !== "true") redirect("/login");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  });
  if (error) redirect("/login?error=credentials");
  await supabase.rpc("log_event", { p_action: "sign_in", p_details: { method: "test" } });
  redirect("/");
}
