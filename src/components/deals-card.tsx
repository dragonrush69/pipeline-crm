import Link from "next/link";
import { Plus } from "lucide-react";
import { Card } from "@/components/page";
import { ButtonLink } from "@/components/ui-kit";
import { ConfidenceBadge, StageBadge } from "@/components/badges";
import { createClient } from "@/lib/supabase/client";
import { getStages } from "@/lib/deals";
import { formatUsd, type Confidence } from "@/lib/domain/pipeline";

type Row = { id: string; name: string; value: number; stage_id: string; expected_close_date: string | null; close_confidence: Confidence };

/** F-031: the deals on a company or contact page. */
export async function DealsCard(props: { companyId?: string; contactId?: string; newHref?: string }) {
  const supabase = await createClient();
  let q = supabase.from("deals").select("id, name, value, stage_id, expected_close_date, close_confidence").is("deleted_at", null).order("created_at", { ascending: false }).limit(50);
  q = props.contactId ? q.eq("contact_id", props.contactId) : q.eq("company_id", props.companyId!);
  const [{ data }, stages] = await Promise.all([q, getStages(supabase)]);
  const deals = (data ?? []) as Row[];
  if (deals.length === 0 && !props.newHref) return null;
  const date = (d: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  return (
    <div id="deals" className="scroll-mt-24">
      <Card title={`Deals (${deals.length})`} action={props.newHref && <ButtonLink href={props.newHref} variant="secondary"><Plus className="size-4" aria-hidden /> New deal</ButtonLink>}>
        {deals.length === 0 ? (
          <p className="text-slate-500">No deals yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {deals.map((d) => {
              const stage = stages.find((s) => s.id === d.stage_id);
              return (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
                  <div className="min-w-0">
                    <Link href={`/deals/view?id=${d.id}`} className="inline-flex min-h-11 items-center font-semibold text-slate-900 underline">{d.name}</Link>
                    <p className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
                      {stage && <StageBadge name={stage.name} kind={stage.kind} />}
                      {stage?.kind === "open" && d.expected_close_date && <>Closes {date(d.expected_close_date)} <ConfidenceBadge confidence={d.close_confidence} compact /></>}
                    </p>
                  </div>
                  <span className="font-semibold text-slate-800">{formatUsd(Number(d.value))}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
