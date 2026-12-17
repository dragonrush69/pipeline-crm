import type { SupabaseClient } from "@supabase/supabase-js";
import type { Confidence, Stage, Step } from "@/lib/domain/pipeline";

// F-031 – F-037: loading deals, stages and sales steps.

export interface DealRow {
  id: string;
  name: string;
  value: number;
  expected_close_date: string | null;
  close_confidence: Confidence;
  close_date_pushes: number;
  stage_id: string;
  owner_id: string;
  team_id: string | null;
  closed_at: string | null;
  going_cold: boolean;
  company: { id: string; name: string } | null;
  contact: { id: string; first_name: string; last_name: string } | null;
  owner: { full_name: string | null; email: string } | null;
  next_task: { title: string; due_at: string | null } | null;
}

export const DEAL_SELECT =
  "id, name, value, expected_close_date, close_confidence, close_date_pushes, stage_id, owner_id, team_id, closed_at, going_cold, company:companies!deals_company_id_fkey(id, name), contact:contacts!deals_contact_id_fkey(id, first_name, last_name), owner:profiles!deals_owner_id_fkey(full_name, email), next_task(title, due_at)";

export async function getStages(supabase: SupabaseClient): Promise<Stage[]> {
  const { data } = await supabase.from("pipeline_stages").select("id, name, position, probability, kind").order("position");
  return (data ?? []) as Stage[];
}

export interface StageStep extends Step { stage_id: string; is_active: boolean }

/** F-035: active steps by stage (admins can also ask for retired ones). */
export async function getSteps(supabase: SupabaseClient, includeRetired = false): Promise<StageStep[]> {
  let q = supabase.from("sales_steps").select("id, stage_id, label, position, is_active").order("position").order("label");
  if (!includeRetired) q = q.eq("is_active", true);
  const { data } = await q;
  return (data ?? []) as StageStep[];
}

export interface TickedStep { deal_id: string; step_id: string; label: string; completed_at: string; completed_by: { full_name: string | null; email: string } | null }

export async function getTicked(supabase: SupabaseClient, dealIds: string[]): Promise<TickedStep[]> {
  if (dealIds.length === 0) return [];
  const { data } = await supabase
    .from("deal_steps")
    .select("deal_id, step_id, label, completed_at, completed_by:profiles!deal_steps_completed_by_fkey(full_name, email)")
    .in("deal_id", dealIds);
  return (data ?? []) as unknown as TickedStep[];
}
