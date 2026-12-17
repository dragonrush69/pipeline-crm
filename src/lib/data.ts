import type { SupabaseClient } from "@supabase/supabase-js";
import type { CurrentUser } from "@/lib/supabase/server";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Option { id: string; label: string; is_active: boolean }
export interface Duplicate { id: string; full_name: string; owner_name: string; can_open: boolean }
export interface SalesPerson { id: string; full_name: string | null; email: string; role: string; team_id: string | null }

/** F-070: active choices, plus the record's current choice if it has since been retired. */
export async function getOptions(supabase: SupabaseClient, list: string, currentId?: string | null): Promise<Option[]> {
  const { data } = await supabase.from("option_values").select("id, label, is_active").eq("list_key", list).order("position");
  return (data ?? []).filter((o) => o.is_active || o.id === currentId);
}

/** F-025: who can be picked as Sales Contact. Managers pick within their team (F-022); admins pick anyone. */
export async function getSalesPeople(supabase: SupabaseClient, user: CurrentUser): Promise<SalesPerson[]> {
  let q = supabase.from("sales_people").select("id, full_name, email, role, team_id").order("full_name");
  if (user.role === "manager") q = q.eq("team_id", user.teamId ?? "00000000-0000-0000-0000-000000000000");
  const { data } = await q;
  return data ?? [];
}

/** Mirrors private.can_write in the database (F-003), so the screen only offers what will work. */
export function canEdit(user: CurrentUser, record: { owner_id: string; team_id: string | null }): boolean {
  if (user.role === "admin") return true;
  if (user.role === "manager") return record.owner_id === user.id || (!!user.teamId && record.team_id === user.teamId);
  if (user.role === "rep") return record.owner_id === user.id;
  return false;
}

export const canChooseSalesContact = (user: CurrentUser) => user.role === "admin" || user.role === "manager";

/** F-013: contacts anywhere in the CRM with this email (only name and Sales Contact are revealed). */
export async function findDuplicates(supabase: SupabaseClient, email: string | undefined, excludeId?: string): Promise<Duplicate[]> {
  if (!email) return [];
  const { data } = await supabase.rpc("find_duplicate_contacts", { p_email: email, p_exclude: excludeId ?? null });
  return (data ?? []) as Duplicate[];
}

/** F-014 / F-021: search contacts by name, email or company name. Returns a PostgREST `or` filter. */
export async function contactSearchFilter(supabase: SupabaseClient, term: string): Promise<string> {
  const { data: matches } = await supabase.from("companies").select("id").ilike("name", `%${term}%`).limit(100);
  const ids = (matches ?? []).map((m) => m.id);
  const like = `%${term}%`;
  return [`first_name.ilike.${like}`, `last_name.ilike.${like}`, `email.ilike.${like}`, ...(ids.length ? [`company_id.in.(${ids.join(",")})`] : [])].join(",");
}
