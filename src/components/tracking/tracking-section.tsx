import { ListTodo } from "lucide-react";
import { Card } from "@/components/page";
import { createClient, type CurrentUser } from "@/lib/supabase/server";
import { getSalesPeople } from "@/lib/data";
import { getTimeZone } from "@/lib/time-zone";
import { loadTracking } from "@/lib/tracking";
import { ACTIVITY_TYPES, suggestNextStep, type ActivityType } from "@/lib/domain/activities";
import { localDate, localDateTime } from "@/lib/domain/time";
import { QuickLog } from "./quick-log";
import { TaskForm } from "./task-form";
import { TaskList } from "./task-list";
import { Timeline } from "./timeline";

export const TRACKING_MESSAGES: Record<string, string> = {
  logged: "Activity logged.",
  opened: "Deal opened.",
  task: "Task added.",
  done: "Task done.",
  reopened: "Task reopened.",
};

/**
 * F-040 – F-043 / F-050: the "what's happened and what's next" part of a deal, contact or company page.
 * Phone order: next step prompt, log buttons, tasks, timeline. Laptop: log + timeline beside tasks.
 */
export async function TrackingSection(props: {
  user: CurrentUser;
  contactId?: string;
  companyId?: string;
  dealId?: string;
  returnTo: string;
  name: string;
  editable: boolean;
  log?: string;
  next?: string;
}) {
  const supabase = await createClient();
  const tz = await getTimeZone();
  const now = new Date();
  const [data, assignees] = await Promise.all([
    loadTracking(supabase, { contactId: props.contactId, companyId: props.companyId, dealId: props.dealId }),
    props.editable && props.user.role !== "rep" ? getSalesPeople(supabase, props.user) : Promise.resolve([]),
  ]);
  const active = (ACTIVITY_TYPES as readonly string[]).includes(props.log ?? "") ? (props.log as ActivityType) : undefined;
  const nextAfter = props.next === "lead" || props.next === "deal" || (ACTIVITY_TYPES as readonly string[]).includes(props.next ?? "") ? (props.next as ActivityType | "lead" | "deal") : undefined;
  const firstName = props.name.split(" ")[0];
  const suggestion = nextAfter ? suggestNextStep(nextAfter, props.contactId || props.dealId ? firstName : props.name, localDate(now, tz)) : undefined;
  const about = props.dealId
    ? { dealId: props.dealId }
    : { contactId: props.contactId, companyId: props.contactId ? undefined : props.companyId };

  return (
    <>
      {props.editable && suggestion && (
        <div id="next-step" className="scroll-mt-24">
          <section aria-label="What's the next step?" className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5 md:p-6">
            <h2 className="mb-1 text-xl font-bold text-slate-900">What&apos;s the next step?</h2>
            <p className="mb-4 text-slate-600">Plan what happens next, so nothing goes quiet.</p>
            <TaskForm
              {...about}
              returnTo={props.returnTo}
              defaultTitle={suggestion.title}
              defaultDate={suggestion.dueDate}
              submitLabel="Add next step"
              cancel={{ href: props.returnTo, label: "Skip" }}
              assignees={assignees}
            />
          </section>
        </div>
      )}

      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[3fr_2fr] lg:items-start">
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          {props.editable && (
            <div className="order-1">
              <QuickLog active={active} {...about} returnTo={props.returnTo} name={props.name} now={localDateTime(now, tz)} />
            </div>
          )}
          <div className="order-3">
            <Timeline activities={data.activities} events={data.events} tz={tz} now={now} showContact={!props.contactId} />
          </div>
        </div>
        <div className="order-2 lg:order-none">
          <div id="tasks" className="scroll-mt-24">
            <Card title={`Tasks (${data.openTasks.length})`}>
              {data.openTasks.length === 0 ? (
                <p className="flex items-center gap-2 text-slate-500">
                  <ListTodo className="size-5" aria-hidden /> No next step yet.
                </p>
              ) : (
                <TaskList tasks={data.openTasks} tz={tz} now={now} userId={props.user.id} returnTo={props.returnTo} editable={props.editable} />
              )}
              {data.doneTasks.length > 0 && (
                <details className="mt-3 border-t border-slate-100 pt-2">
                  <summary className="flex min-h-11 cursor-pointer items-center font-medium text-slate-600">Recently done ({data.doneTasks.length})</summary>
                  <TaskList tasks={data.doneTasks} tz={tz} now={now} userId={props.user.id} returnTo={props.returnTo} editable={props.editable} />
                </details>
              )}
              {props.editable && (
                <details className="mt-3 rounded-xl border border-slate-200" open={false}>
                  <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold text-slate-800">Add a task</summary>
                  <div className="border-t border-slate-200 p-4">
                    <TaskForm {...about} returnTo={props.returnTo} submitLabel="Add task" assignees={assignees} />
                  </div>
                </details>
              )}
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
