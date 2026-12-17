import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";

// The app runs entirely in the browser (GitHub Pages, D-029). Every request goes to Supabase as the
// signed-in user, so Row Level Security decides what they can see and change (F-003, S-01).
// Only the public anon key is ever used here; the service-role key never reaches the app (S-03).

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  client ??= createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return client;
}

/** Same name as before, so screens and actions didn't need to change. */
export async function createClient(): Promise<SupabaseClient> {
  return supabase();
}

export type Role = "admin" | "manager" | "rep" | "viewer";

export interface CurrentUser {
  id: string;
  email: string;
  fullName: string | null;
  role: Role;
  teamId: string | null;
}

let current: CurrentUser | null = null;
export const setCurrentUser = (u: CurrentUser | null) => {
  current = u;
};

/** The signed-in, active user (set by the session gate before any screen loads). */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  return current;
}

/** Reads the session and profile. "inactive" means signed in but deactivated (F-093). */
export async function loadCurrentUser(): Promise<CurrentUser | null | "inactive"> {
  const sb = supabase();
  const {
    data: { session },
  } = await sb.auth.getSession();
  if (!session) return null;
  const { data } = await sb.from("profiles").select("id, email, full_name, role, team_id, is_active").eq("id", session.user.id).maybeSingle();
  if (!data || !data.is_active) return "inactive";
  return { id: data.id, email: data.email, fullName: data.full_name, role: data.role, teamId: data.team_id };
}
