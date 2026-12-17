import { redirect } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { getCurrentUser } from "@/lib/supabase/server";
import { TimeZoneSync } from "@/components/time-zone-sync";
import { cookies } from "next/headers";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const tz = (await cookies()).get("tz")?.value;

  return (
    <div className="min-h-dvh bg-slate-100 lg:flex">
      <TimeZoneSync current={tz ? decodeURIComponent(tz) : undefined} />
      <AppNav isAdmin={user.role === "admin"} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 md:px-8 md:pb-10 lg:pt-10">{children}</main>
    </div>
  );
}
