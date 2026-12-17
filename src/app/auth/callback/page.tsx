"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loading } from "@/lib/runtime";
import { supabase } from "@/lib/supabase/client";

/** F-001: Google sends the user back here. Uninvited accounts are refused by the database. */
export default function AuthCallback() {
  const router = useRouter();
  useEffect(() => {
    const params = new URLSearchParams(window.location.search + window.location.hash.replace(/^#/, "&"));
    const providerError = params.get("error_description") ?? params.get("error");
    if (providerError) {
      // Supabase reports the sign-up trigger's refusal as a database error.
      router.replace(`/login?error=${/database error|access not granted/i.test(providerError) ? "access" : "google"}`);
      return;
    }
    // The Supabase client swaps the code in the address for a session as it starts up.
    supabase()
      .auth.getSession()
      .then(async ({ data }) => {
        if (!data.session) return router.replace("/login?error=google");
        await supabase().rpc("log_event", { p_action: "sign_in", p_details: { method: "google" } });
        router.replace("/");
      });
  }, [router]);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-100">
      <Loading />
    </main>
  );
}
