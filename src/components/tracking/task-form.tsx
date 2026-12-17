"use client";

import { useActionState } from "react";
import { ButtonLink, Field, FormMessage, SubmitButton, inputClass, keep, selectClass } from "@/components/ui-kit";
import { addTask } from "@/app/(app)/tracking/actions";
import type { FormState } from "@/app/(app)/companies/actions";
import { PRIORITIES, PRIORITY_LABEL } from "@/lib/domain/activities";
import type { SalesPerson } from "@/lib/data";

/** F-050 / F-043: add a task, or answer "What's the next step?". */
export function TaskForm(props: {
  contactId?: string;
  companyId?: string;
  dealId?: string;
  returnTo: string;
  defaultTitle?: string;
  defaultDate?: string;
  submitLabel: string;
  cancel?: { href: string; label: string };
  assignees?: SalesPerson[];
  salesStepId?: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(addTask, {});
  const e = state.errors ?? {};
  const v = keep(state);
  return (
    <form action={action} className="space-y-4" noValidate data-testid="task-form">
      <input type="hidden" name="returnTo" value={props.returnTo} />
      {props.contactId && <input type="hidden" name="contactId" value={props.contactId} />}
      {props.companyId && <input type="hidden" name="companyId" value={props.companyId} />}
      {props.dealId && <input type="hidden" name="dealId" value={props.dealId} />}
      {props.salesStepId && <input type="hidden" name="salesStepId" value={props.salesStepId} />}
      <FormMessage message={state.message} />
      <Field label="Task" name="title" error={e.title}>
        {(a) => <input {...a} name="title" defaultValue={v("title", props.defaultTitle)} className={inputClass} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Due date" name="dueDate" error={e.dueDate}>
          {(a) => <input {...a} name="dueDate" type="date" defaultValue={v("dueDate", props.defaultDate)} className={inputClass} />}
        </Field>
        <Field label="Time" name="dueTime" error={e.dueTime} hint="Optional. 9:00 AM if left blank.">
          {(a) => <input {...a} name="dueTime" type="time" defaultValue={v("dueTime")} className={inputClass} />}
        </Field>
        <Field label="Priority" name="priority" error={e.priority}>
          {(a) => (
            <select {...a} name="priority" defaultValue={v("priority", "normal")} className={selectClass}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {props.assignees && props.assignees.length > 0 && (
        <Field label="Assigned to" name="assigneeId" error={e.assigneeId}>
          {(a) => (
            <select {...a} name="assigneeId" defaultValue={v("assigneeId")} className={selectClass}>
              <option value="">Me</option>
              {props.assignees!.map((p) => (
                <option key={p.id} value={p.id}>{p.full_name ?? p.email}</option>
              ))}
            </select>
          )}
        </Field>
      )}
      <div className="flex flex-wrap gap-3">
        <SubmitButton>{props.submitLabel}</SubmitButton>
        {props.cancel && <ButtonLink href={props.cancel.href} variant="secondary">{props.cancel.label}</ButtonLink>}
      </div>
    </form>
  );
}
