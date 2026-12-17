import { Check, Handshake } from "lucide-react";
import { Card } from "@/components/page";
import { ButtonLink, SubmitButton } from "@/components/ui-kit";
import { inputClass, selectClass } from "@/components/styles";
import { LEAD_STATUS_LABEL, daysAgo, type LeadStatus } from "@/lib/domain/leads";
import type { Option } from "@/lib/data";
import { cn } from "@/lib/utils";
import { setLeadStatus } from "../../leads/actions";

const STEPS: LeadStatus[] = ["new", "contacted", "qualified"];

/** F-011: lead status, with Unqualified needing a reason (F-073). */
export function LeadStatusCard(props: {
  id: string;
  status: LeadStatus;
  changedAt: string | null;
  reason: string | null;
  reasonNotes: string | null;
  reasons: Option[];
  editable: boolean;
}) {
  const current = STEPS.indexOf(props.status);
  return (
    <div id="lead-status" className="scroll-mt-24">
      <Card title="Lead status">
        <ol className="grid grid-cols-3 gap-2" aria-label="Lead stages">
          {STEPS.map((step, i) => {
            const isCurrent = step === props.status;
            const done = current > i;
            const label = (
              <>
                {done && <Check className="size-4" aria-hidden />}
                {LEAD_STATUS_LABEL[step]}
              </>
            );
            const style = cn(
              "flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl border px-2 text-center font-semibold",
              isCurrent ? "border-slate-900 bg-slate-900 text-white" : done ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-white text-slate-600",
            );
            return (
              <li key={step} aria-current={isCurrent ? "step" : undefined}>
                {props.editable && !isCurrent ? (
                  <form action={setLeadStatus}>
                    <input type="hidden" name="id" value={props.id} />
                    <input type="hidden" name="status" value={step} />
                    <button type="submit" className={cn(style, "hover:border-slate-400")} aria-label={`Move to ${LEAD_STATUS_LABEL[step]}`}>
                      {label}
                    </button>
                  </form>
                ) : (
                  <span className={style}>{label}</span>
                )}
              </li>
            );
          })}
        </ol>

        {props.changedAt && (
          <p className="mt-3 text-sm text-slate-500">
            {LEAD_STATUS_LABEL[props.status]} {daysAgo(props.changedAt)}
          </p>
        )}

        {props.status === "qualified" && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 px-4 py-3">
            <p className="text-emerald-900">Qualified. The next step is to open a deal.</p>
            {props.editable && (
              <ButtonLink href={`/deals/new?lead=${props.id}`}>
                <Handshake className="size-4" aria-hidden /> Open a deal
              </ButtonLink>
            )}
          </div>
        )}

        {props.status === "unqualified" ? (
          <div className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4">
            <p>
              <span className="font-semibold text-slate-900">Unqualified:</span> {props.reason ?? "No reason given"}
            </p>
            {props.reasonNotes && <p className="whitespace-pre-line text-slate-700">{props.reasonNotes}</p>}
            {props.editable && (
              <form action={setLeadStatus}>
                <input type="hidden" name="id" value={props.id} />
                <input type="hidden" name="status" value="contacted" />
                <SubmitButton variant="secondary">Reopen lead</SubmitButton>
              </form>
            )}
          </div>
        ) : (
          props.editable && (
            <details className="group mt-4 rounded-xl border border-slate-200">
              <summary className="flex min-h-12 cursor-pointer list-none items-center px-4 font-semibold text-slate-700 [&::-webkit-details-marker]:hidden">
                Mark as unqualified…
              </summary>
              <form action={setLeadStatus} className="space-y-4 border-t border-slate-200 p-4">
                <input type="hidden" name="id" value={props.id} />
                <input type="hidden" name="status" value="unqualified" />
                <div className="space-y-1.5">
                  <label htmlFor="reasonId" className="block text-sm font-semibold text-slate-700">Reason</label>
                  <select id="reasonId" name="reasonId" required defaultValue="" className={selectClass}>
                    <option value="" disabled>Pick a reason</option>
                    {props.reasons.map((r) => (
                      <option key={r.id} value={r.id}>{r.label}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="reasonNotes" className="block text-sm font-semibold text-slate-700">Notes <span className="font-normal text-slate-500">(optional)</span></label>
                  <textarea id="reasonNotes" name="notes" rows={3} className={`${inputClass} py-3`} />
                </div>
                <SubmitButton variant="danger">Mark unqualified</SubmitButton>
              </form>
            </details>
          )
        )}
      </Card>
    </div>
  );
}
