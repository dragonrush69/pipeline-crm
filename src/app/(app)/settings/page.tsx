import { redirect } from "next/navigation";
import { ComingSoon } from "@/components/coming-soon";
import { getCurrentUser } from "@/lib/supabase/server";

export const metadata = { title: "Settings · Pipeline CRM" };

/** F-002: admins only. (The database enforces this too; this keeps the screen away from others.) */
export default async function Page() {
  const user = await getCurrentUser();
  if (user?.role !== "admin") redirect("/");
  return <ComingSoon title="Settings" features="F-002, F-004, F-030" />;
}
