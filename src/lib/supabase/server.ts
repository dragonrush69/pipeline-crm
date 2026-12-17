import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Server-side Supabase client acting as the signed-in user, so Row Level Security applies (F-003). */
export async function createClient(): Promise<SupabaseClient> {
  const cookieStore = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component; the middleware refreshes the session instead.
        }
      },
    },
  });
}

export type Role = "admin" | "manager" | "rep" | "viewer";

export interface CurrentUser {
  id: string;
  email: string;
  fullName: string | null;
  role: Role;
  teamId: string | null;
}

/** The signed-in, active user, or null. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, team_id, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (!data || !data.is_active) return null;
  return { id: data.id, email: data.email, fullName: data.full_name, role: data.role, teamId: data.team_id };
}
