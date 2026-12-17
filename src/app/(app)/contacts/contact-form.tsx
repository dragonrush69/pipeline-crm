"use client";

import { useActionState } from "react";
import { ButtonLink, Field, FormMessage, SubmitButton, inputClass, keep, selectClass } from "@/components/ui-kit";
import { DuplicateWarning, OptionField, SalesContactField } from "@/components/record-fields";
import type { Option, SalesPerson } from "@/lib/data";
import { saveContact } from "./actions";
import type { FormState } from "../companies/actions";

export interface ContactFormValues {
  id?: string;
  first_name?: string;
  last_name?: string;
  job_title?: string | null;
  email?: string | null;
  phone?: string | null;
  company_id?: string | null;
  source_id?: string | null;
  owner_id?: string;
  notes?: string | null;
}

/** F-021. */
export function ContactForm(props: {
  contact?: ContactFormValues;
  companies: { id: string; name: string }[];
  sources: Option[];
  salesPeople: SalesPerson[];
  chooseSalesContact: boolean;
  currentSalesContact: string;
  returnToCompany?: boolean;
  cancelHref: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(saveContact, {});
  const c = props.contact ?? {};
  const e = state.errors ?? {};
  const v = keep(state);
  return (
    <form action={action} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 md:p-8" noValidate>
      {c.id && <input type="hidden" name="id" value={c.id} />}
      {props.returnToCompany && <input type="hidden" name="returnToCompany" value="yes" />}
      <FormMessage message={state.message} />
      <DuplicateWarning duplicates={state.duplicates} />
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="First name" name="firstName" error={e.firstName}>
          {(a) => <input {...a} name="firstName" defaultValue={v("firstName", c.first_name)} autoComplete="off" className={inputClass} />}
        </Field>
        <Field label="Last name" name="lastName" error={e.lastName}>
          {(a) => <input {...a} name="lastName" defaultValue={v("lastName", c.last_name)} autoComplete="off" className={inputClass} />}
        </Field>
        <Field label="Job title" name="jobTitle" error={e.jobTitle}>
          {(a) => <input {...a} name="jobTitle" defaultValue={v("jobTitle", c.job_title)} className={inputClass} />}
        </Field>
        <Field label="Company" name="companyId" error={e.companyId} hint="A contact belongs to one company at a time.">
          {(a) => (
            <select {...a} name="companyId" defaultValue={v("companyId", c.company_id)} className={selectClass}>
              <option value="">No company</option>
              {props.companies.map((co) => (
                <option key={co.id} value={co.id}>{co.name}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Email" name="email" error={e.email}>
          {(a) => <input {...a} name="email" type="email" inputMode="email" defaultValue={v("email", c.email)} autoComplete="off" className={inputClass} />}
        </Field>
        <Field label="Phone" name="phone" error={e.phone}>
          {(a) => <input {...a} name="phone" type="tel" inputMode="tel" defaultValue={v("phone", c.phone)} autoComplete="off" className={inputClass} />}
        </Field>
        <OptionField label="Source" name="sourceId" value={v("sourceId", c.source_id)} error={e.sourceId} hint="Where they came from. Admins manage this list." options={props.sources} empty="Not set" />
        <SalesContactField
          value={v("ownerId", c.owner_id)}
          error={e.ownerId}
          hint="The sales person responsible for this contact."
          salesPeople={props.salesPeople}
          choose={props.chooseSalesContact}
          currentName={props.currentSalesContact}
        />
        <div className="md:col-span-2">
          <Field label="Notes" name="notes" error={e.notes}>
            {(a) => <textarea {...a} name="notes" rows={4} defaultValue={v("notes", c.notes)} className={`${inputClass} py-3`} />}
          </Field>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <SubmitButton>{c.id ? "Save changes" : "Create contact"}</SubmitButton>
        <ButtonLink href={props.cancelHref} variant="secondary">Cancel</ButtonLink>
      </div>
    </form>
  );
}
