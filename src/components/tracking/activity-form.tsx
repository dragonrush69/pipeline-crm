"use client";

import { useActionState } from "react";
import { ButtonLink, Field, FormMessage, SubmitButton, inputClass, keep } from "@/components/ui-kit";
import { logActivity } from "@/app/(app)/tracking/actions";
import type { FormState } from "@/app/(app)/companies/actions";
import { ACTIVITY_LABEL, hasDuration, type ActivityType } from "@/lib/domain/activities";

/** F-040: the short form behind each quick log button. */
export function ActivityForm(props: {
  type: ActivityType;
  contactId?: string;
  companyId?: string;
  dealId?: string;
  returnTo: string;
  defaultSubject: string;
  now: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(logActivity, {});
  const e = state.errors ?? {};
  const v = keep(state);
  const label = ACTIVITY_LABEL[props.type];
  return (
    <form action={action} className="mt-4 space-y-4 rounded-xl bg-slate-50 p-4" noValidate data-testid="activity-form">
      <input type="hidden" name="type" value={props.type} />
      <input type="hidden" name="returnTo" value={props.returnTo} />
      {props.contactId && <input type="hidden" name="contactId" value={props.contactId} />}
      {props.companyId && <input type="hidden" name="companyId" value={props.companyId} />}
      {props.dealId && <input type="hidden" name="dealId" value={props.dealId} />}
      <h3 className="text-lg font-bold text-slate-900">Log a {label.toLowerCase()}</h3>
      <FormMessage message={state.message} />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <Field label="Subject" name="subject" error={e.subject}>
            {(a) => <input {...a} name="subject" defaultValue={v("subject", props.defaultSubject)} className={inputClass} />}
          </Field>
        </div>
        <Field label="When" name="occurredAt" error={e.occurredAt}>
          {(a) => <input {...a} name="occurredAt" type="datetime-local" defaultValue={v("occurredAt", props.now)} className={inputClass} />}
        </Field>
        {hasDuration(props.type) ? (
          <Field label="Duration (minutes)" name="duration" error={e.duration}>
            {(a) => <input {...a} name="duration" type="number" inputMode="numeric" min={0} max={1440} defaultValue={v("duration")} className={inputClass} />}
          </Field>
        ) : (
          <div className="hidden md:block" />
        )}
        {props.type !== "note" && (
          <div className="md:col-span-2">
            <Field label="Outcome" name="outcome" error={e.outcome} hint="e.g. Interested, Left voicemail, No answer">
              {(a) => <input {...a} name="outcome" defaultValue={v("outcome")} className={inputClass} />}
            </Field>
          </div>
        )}
        <div className="md:col-span-2">
          <Field label={props.type === "note" ? "Note" : "Details"} name="details" error={e.details}>
            {(a) => <textarea {...a} name="details" rows={4} defaultValue={v("details")} className={`${inputClass} py-3`} />}
          </Field>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <SubmitButton>Save {label.toLowerCase()}</SubmitButton>
        <ButtonLink href={`${props.returnTo}#log`} variant="secondary">Cancel</ButtonLink>
      </div>
    </form>
  );
}
