"use client";

import { clientPage, redirect } from "@/lib/runtime";
import { ComingSoon } from "@/components/coming-soon";
import { getCurrentUser } from "@/lib/supabase/client";

/** F-002: admins only. (The database enforces this too; this keeps the screen away from others.) */
async function Page() {
  const user = await getCurrentUser();
  if (user?.role !== "admin") redirect("/");
  return <ComingSoon title="Settings" features="F-002, F-004, F-030" />;
}

export default clientPage(Page, "Settings");
