"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { Loading, NavigationBridge, resetScreens } from "@/lib/runtime";
import { loadCurrentUser, setCurrentUser, supabase, type CurrentUser } from "@/lib/supabase/client";

/**
 * F-001 / F-093: only signed-in, active users get past here. The database enforces this as well:
 * without a session, or once deactivated, every query comes back empty or refused (S-01, S-04).
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<CurrentUser | null>(null);

  useEffect(() => {
    let live = true;
    loadCurrentUser().then(async (u) => {
      if (!live) return;
      if (u === null) return router.replace("/login");
      if (u === "inactive") {
        await supabase().auth.signOut({ scope: "local" });
        return router.replace("/login?error=inactive");
      }
      setCurrentUser(u);
      setUser((prev) => (prev && JSON.stringify(prev) === JSON.stringify(u) ? prev : u));
    });
    return () => {
      live = false;
    };
  }, [pathname, router]); // checked again on every page change, like the old middleware

  useEffect(() => {
    const { data } = supabase().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") resetScreens();
      if (event === "SIGNED_OUT") {
        setCurrentUser(null);
        router.replace("/login");
      }
    });
    return () => data.subscription.unsubscribe();
  }, [router]);

  // F-094: record that this person opened the app (the database keeps one a day).
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    supabase()
      .rpc("log_app_open", { p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone })
      .then(() => undefined);
  }, [userId]);

  if (!user) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-100">
        <Loading />
      </div>
    );
  }
  return (
    <div className="min-h-dvh bg-slate-100 lg:flex">
      <NavigationBridge />
      <AppNav isAdmin={user.role === "admin"} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 md:px-8 md:pb-10 lg:pt-10">
        <Suspense fallback={<Loading />}>{children}</Suspense>
      </main>
    </div>
  );
}
