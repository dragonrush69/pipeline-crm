import Link from "next/link";
import { AlertCircle, CalendarClock, Check, RotateCcw } from "lucide-react";
import { formatWhen } from "@/lib/domain/time";
import { personLabel, type TaskRow } from "@/lib/tracking";
import { setTaskStatus } from "@/app/(app)/tracking/actions";
import { cn } from "@/lib/utils";

/** F-050 / F-051: tasks with a big tick button. */
export function TaskList(props: { tasks: TaskRow[]; tz: string; now: Date; userId: string; returnTo: string; editable: boolean; showRecord?: boolean }) {
  return (
    <ul className="divide-y divide-slate-100">
      {props.tasks.map((t) => {
        const due = t.due_at ? new Date(t.due_at) : null;
        const overdue = t.status === "open" && !!due && due < props.now;
        const done = t.status === "done";
        const record = t.deal
          ? { href: `/deals/view?id=${t.deal.id}`, label: t.deal.name }
          : t.contact
          ? { href: `/contacts/view?id=${t.contact.id}`, label: `${t.contact.first_name} ${t.contact.last_name}`.trim() }
          : t.company
            ? { href: `/companies/view?id=${t.company.id}`, label: t.company.name }
            : null;
        return (
          <li key={t.id} className="flex items-start gap-3 py-3" data-testid="task">
            {props.editable && (
              <form action={setTaskStatus}>
                <input type="hidden" name="id" value={t.id} />
                <input type="hidden" name="status" value={done ? "open" : "done"} />
                <input type="hidden" name="returnTo" value={props.returnTo} />
                <button
                  type="submit"
                  aria-label={done ? `Reopen "${t.title}"` : `Mark "${t.title}" done`}
                  className={cn(
                    "flex size-11 shrink-0 items-center justify-center rounded-full border-2",
                    done ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white text-transparent hover:border-emerald-600 hover:text-emerald-600",
                  )}
                >
                  {done ? <RotateCcw className="size-4" aria-hidden /> : <Check className="size-5" aria-hidden />}
                </button>
              </form>
            )}
            <div className="min-w-0 flex-1 pt-1.5">
              <p className={cn("font-semibold text-slate-900", done && "text-slate-500 line-through")}>
                {t.title}
                {t.priority === "high" && !done && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-800">High</span>}
              </p>
              <p className={cn("mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm", overdue ? "font-medium text-red-700" : "text-slate-500")}>
                {overdue ? <AlertCircle className="size-4" aria-hidden /> : <CalendarClock className="size-4" aria-hidden />}
                {done ? `Done ${t.completed_at ? formatWhen(new Date(t.completed_at), props.tz, props.now, false) : ""}` : due ? `${overdue ? "Overdue · " : ""}${formatWhen(due, props.tz, props.now)}` : "No due date"}
                {t.owner_id !== props.userId && <span className="text-slate-500">· {personLabel(t.assignee)}</span>}
              </p>
              {props.showRecord && record && (
                <Link href={record.href} className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-slate-700 underline">
                  {record.label}
                </Link>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
