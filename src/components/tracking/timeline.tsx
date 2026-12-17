import Link from "next/link";
import { History } from "lucide-react";
import { Card } from "@/components/page";
import { ACTIVITY_LABEL } from "@/lib/domain/activities";
import { formatWhen } from "@/lib/domain/time";
import { personLabel, type ActivityRow, type EventRow } from "@/lib/tracking";
import { ACTIVITY_ICON } from "./quick-log";

type Item = { at: string; activity?: ActivityRow; event?: EventRow };

/** F-041: activities and key changes, newest first. */
export function Timeline(props: { activities: ActivityRow[]; events: EventRow[]; tz: string; now: Date; showContact?: boolean }) {
  const items: Item[] = [
    ...props.activities.map((a) => ({ at: a.occurred_at, activity: a })),
    ...props.events.map((e) => ({ at: e.created_at, event: e })),
  ]
    .sort((x, y) => y.at.localeCompare(x.at))
    .slice(0, 50);

  return (
    <div id="timeline" className="scroll-mt-24">
      <Card title="Timeline">
        {items.length === 0 ? (
          <p className="text-slate-500">Nothing yet. Log a call, email, meeting or note above.</p>
        ) : (
          <ol className="relative space-y-5 border-l-2 border-slate-100 pl-6">
            {items.map(({ activity: a, event: e }) =>
              a ? (
                <li key={a.id} className="relative" data-testid="timeline-activity">
                  {(() => {
                    const Icon = ACTIVITY_ICON[a.type];
                    return (
                      <span className="absolute top-0 -left-[39px] flex size-7 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-white">
                        <Icon className="size-3.5" aria-hidden />
                      </span>
                    );
                  })()}
                  <p className="font-semibold text-slate-900">
                    <span className="sr-only">{ACTIVITY_LABEL[a.type]}: </span>
                    {a.subject}
                    {a.outcome && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-sm font-medium text-slate-700">{a.outcome}</span>}
                  </p>
                  <p className="text-sm text-slate-500">
                    {ACTIVITY_LABEL[a.type]} · {personLabel(a.logged_by)} · {formatWhen(new Date(a.occurred_at), props.tz, props.now)}
                    {a.duration_minutes ? ` · ${a.duration_minutes} min` : ""}
                  </p>
                  {props.showContact && a.contact && (
                    <Link href={`/contacts/view?id=${a.contact.id}`} className="inline-flex min-h-11 items-center text-sm font-medium text-slate-700 underline">
                      {`${a.contact.first_name} ${a.contact.last_name}`.trim()}
                    </Link>
                  )}
                  {a.details && <p className="mt-1 whitespace-pre-line text-slate-700">{a.details}</p>}
                </li>
              ) : (
                <li key={e!.id} className="relative" data-testid="timeline-event">
                  <span className="absolute top-0.5 -left-[35px] flex size-5 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-slate-600">
                    <History className="size-3" aria-hidden />
                  </span>
                  <p className="text-slate-700">{e!.summary}</p>
                  <p className="text-sm text-slate-500">
                    {personLabel(e!.actor)} · {formatWhen(new Date(e!.created_at), props.tz, props.now)}
                  </p>
                </li>
              ),
            )}
          </ol>
        )}
      </Card>
    </div>
  );
}
