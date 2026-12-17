"use client";

import { useActionState } from "react";
import { ButtonLink, Field, FormMessage, SubmitButton, inputClass, keep, selectClass } from "@/components/ui-kit";
import { DuplicateWarning, OptionField, SalesContactField } from "@/components/record-fields";
import type { Option, SalesPerson } from "@/lib/data";
import type { FormState } from "../companies/actions";
import { saveLead } from "./actions";

/** F-010 / F-013. */
export function LeadForm(props: {
  companies: { id: string; name: string }[];
  sources: Option[];
  salesPeople: SalesPerson[];
  chooseSalesContact: boolean;
  currentSalesContact: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(saveLead, {});
  const e = state.errors ?? {};
  const v = keep(state);
  return (
    <form action={action} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 md:p-8" noValidate>
      <FormMessage message={state.message} />
      <DuplicateWarning duplicates={state.duplicates} />
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="First name" name="firstName" error={e.firstName}>
          {(a) => <input {...a} name="firstName" defaultValue={v("firstName")} autoComplete="off" className={inputClass} />}
        </Field>
        <Field label="Last name" name="lastName" error={e.lastName}>
          {(a) => <input {...a} name="lastName" defaultValue={v("lastName")} autoComplete="off" className={inputClass} />}
        </Field>
        <Field label="Email" name="email" error={e.email} hint="An email or a phone number is needed.">
          {(a) => <input {...a} name="email" type="email" inputMode="email" defaultValue={v("email")} autoComplete="off" className={inputClass} />}
        </Field>
        <Field label="Phone" name="phone" error={e.phone}>
          {(a) => <input {...a} name="phone" type="tel" inputMode="tel" defaultValue={v("phone")} autoComplete="off" className={inputClass} />}
        </Field>
        <Field label="Job title" name="jobTitle" error={e.jobTitle}>
          {(a) => <input {...a} name="jobTitle" defaultValue={v("jobTitle")} className={inputClass} />}
        </Field>
        <OptionField label="Source" name="sourceId" value={v("sourceId")} error={e.sourceId} hint="Where the lead came from." options={props.sources} empty="Not set" />

        <fieldset className="space-y-4 rounded-xl bg-slate-50 p-4 md:col-span-2">
          <legend className="sr-only">Company</legend>
          <p className="text-sm font-semibold text-slate-700">Company <span className="font-normal text-slate-500">(optional)</span></p>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Existing company" name="companyId" error={e.companyId}>
              {(a) => (
                <select {...a} name="companyId" defaultValue={v("companyId")} className={selectClass}>
                  <option value="">None</option>
                  {props.companies.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Or a new company" name="newCompanyName" error={e.newCompanyName} hint="Creates the company as a Prospect.">
              {(a) => <input {...a} name="newCompanyName" defaultValue={v("newCompanyName")} autoComplete="off" className={inputClass} />}
            </Field>
          </div>
          {e.newCompanyName?.startsWith("We already have") && (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium text-slate-800">
              <input type="checkbox" name="createCompanyAnyway" value="yes" className="size-6 accent-slate-900" />
              Create a new company anyway
            </label>
          )}
        </fieldset>

        <SalesContactField
          value={v("ownerId")}
          error={e.ownerId}
          hint="The sales person following up this lead."
          salesPeople={props.salesPeople}
          choose={props.chooseSalesContact}
          currentName={props.currentSalesContact}
        />
        <div className="md:col-span-2">
          <Field label="Notes" name="notes" error={e.notes}>
            {(a) => <textarea {...a} name="notes" rows={4} defaultValue={v("notes")} className={`${inputClass} py-3`} />}
          </Field>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <SubmitButton>Add lead</SubmitButton>
        <ButtonLink href="/leads" variant="secondary">Cancel</ButtonLink>
      </div>
    </form>
  );
}
