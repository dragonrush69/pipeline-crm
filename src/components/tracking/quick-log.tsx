import Link from "next/link";
import { Mail, Phone, StickyNote, Users } from "lucide-react";
import { Card } from "@/components/page";
import { ACTIVITY_LABEL, ACTIVITY_TYPES, type ActivityType } from "@/lib/domain/activities";
import { cn } from "@/lib/utils";
import { ActivityForm } from "./activity-form";
import { withParams } from "@/lib/runtime";

export const ACTIVITY_ICON = { call: Phone, email: Mail, meeting: Users, note: StickyNote } as const;

/** F-040: big Call / Email / Meeting / Note buttons; the chosen one opens its form. */
export function QuickLog(props: { active?: ActivityType; contactId?: string; companyId?: string; dealId?: string; returnTo: string; name: string; now: string }) {
  const subject: Record<ActivityType, string> = {
    call: `Call with ${props.name}`,
    email: `Email to ${props.name}`,
    meeting: `Meeting with ${props.name}`,
    note: "Note",
  };
  return (
    <div id="log" className="scroll-mt-24">
      <Card title="Log activity">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ACTIVITY_TYPES.map((t) => {
            const Icon = ACTIVITY_ICON[t];
            const on = props.active === t;
            return (
              <Link
                key={t}
                href={on ? `${props.returnTo}#log` : withParams(`${props.returnTo}#log`, `log=${t}`)}
                aria-current={on ? "true" : undefined}
                className={cn(
                  "flex min-h-14 items-center justify-center gap-2 rounded-xl border font-semibold",
                  on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50",
                )}
              >
                <Icon className="size-5" aria-hidden /> {ACTIVITY_LABEL[t]}
              </Link>
            );
          })}
        </div>
        {props.active && (
          <ActivityForm
            key={props.active}
            type={props.active}
            contactId={props.contactId}
            companyId={props.companyId}
            dealId={props.dealId}
            returnTo={props.returnTo}
            defaultSubject={subject[props.active]}
            now={props.now}
          />
        )}
      </Card>
    </div>
  );
}
