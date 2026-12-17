import { ArrowDown, ArrowUp } from "lucide-react";
import { Card } from "@/components/page";
import { SubmitButton } from "@/components/ui-kit";
import { buttonClass, inputClass } from "@/components/styles";
import type { StageStep } from "@/lib/deals";
import type { Stage } from "@/lib/domain/pipeline";
import { cn } from "@/lib/utils";
import { addStep, moveStep, renameStep, setStepActive } from "./actions";

/** F-074: the checklist for each open deal stage. */
export function SalesStepsCard({ stages, steps }: { stages: Stage[]; steps: StageStep[] }) {
  return (
    <div id="sales-steps" className="scroll-mt-24">
      <Card title="Sales steps">
        <p className="-mt-2 mb-4 text-slate-500">
          The checklist for each deal stage. Steps guide the team but don&apos;t stop a deal moving on. Renaming or retiring a step doesn&apos;t change deals that already ticked it.
        </p>
        <div className="space-y-6">
          {stages.filter((s) => s.kind === "open").map((stage) => {
            const rows = steps.filter((s) => s.stage_id === stage.id);
            return (
              <section key={stage.id} aria-label={`${stage.name} steps`} className="rounded-xl border border-slate-200">
                <h3 className="border-b border-slate-200 px-4 py-3 font-bold text-slate-900">{stage.name}</h3>
                {rows.length > 0 && (
                  <ul className="divide-y divide-slate-100">
                    {rows.map((s, i) => (
                      <li key={s.id} className="flex flex-wrap items-center gap-2 p-3" data-testid="step-row">
                        <form action={renameStep} className="flex min-w-0 flex-1 basis-56 items-center gap-2">
                          <input type="hidden" name="id" value={s.id} />
                          <label className="sr-only" htmlFor={`step-${s.id}`}>Step name</label>
                          <input id={`step-${s.id}`} name="label" defaultValue={s.label} className={cn(inputClass, !s.is_active && "text-slate-500 line-through")} />
                          <SubmitButton variant="secondary">Save</SubmitButton>
                        </form>
                        {!s.is_active && <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-600">Retired</span>}
                        <div className="flex items-center gap-1">
                          {(["up", "down"] as const).map((dir) => (
                            <form key={dir} action={moveStep}>
                              <input type="hidden" name="id" value={s.id} />
                              <input type="hidden" name="direction" value={dir} />
                              <button
                                type="submit"
                                disabled={dir === "up" ? i === 0 : i === rows.length - 1}
                                aria-label={`Move ${s.label} ${dir}`}
                                className={cn(buttonClass("secondary"), "px-0")}
                              >
                                {dir === "up" ? <ArrowUp className="size-5" /> : <ArrowDown className="size-5" />}
                              </button>
                            </form>
                          ))}
                          <form action={setStepActive}>
                            <input type="hidden" name="id" value={s.id} />
                            <input type="hidden" name="active" value={String(!s.is_active)} />
                            <SubmitButton variant={s.is_active ? "danger" : "secondary"}>{s.is_active ? "Retire" : "Restore"}</SubmitButton>
                          </form>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <form action={addStep} className="flex flex-wrap items-end gap-2 border-t border-slate-100 p-3">
                  <input type="hidden" name="stageId" value={stage.id} />
                  <div className="min-w-0 flex-1 basis-56">
                    <label htmlFor={`add-step-${stage.id}`} className="mb-1.5 block text-sm font-semibold text-slate-700">New step for {stage.name}</label>
                    <input id={`add-step-${stage.id}`} name="label" placeholder="e.g. Demo given" className={inputClass} />
                  </div>
                  <SubmitButton>Add step</SubmitButton>
                </form>
              </section>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
