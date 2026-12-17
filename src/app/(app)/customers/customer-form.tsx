"use client";

import { useActionState } from "react";
import { ButtonLink, Field, FormMessage, SubmitButton, inputClass, selectClass } from "@/components/ui-kit";
import { saveCustomer } from "./actions";
import type { FormState } from "../companies/actions";

export interface CustomerFormValues {
  id?: string;
  first_name?: string;
  last_name?: string;
  job_title?: string | null;
  email?: string | null;
  phone?: string | null;
  company_id?: string | null;
  notes?: string | null;
}

/** F-021. */
export function CustomerForm(props: {
  customer?: CustomerFormValues;
  companies: { id: string; name: string }[];
  returnToCompany?: boolean;
  cancelHref: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(saveCustomer, {});
  const c = props.customer ?? {};
  const e = state.errors ?? {};
  return (
    <form action={action} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 md:p-8" noValidate>
      {c.id && <input type="hidden" name="id" value={c.id} />}
      {props.returnToCompany && <input type="hidden" name="returnToCompany" value="yes" />}
      <FormMessage message={state.message} />
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="First name" name="firstName" error={e.firstName}>
          {(a) => <input {...a} name="firstName" defaultValue={c.first_name ?? ""} autoComplete="off" className={inputClass} />}
        </Field>
        <Field label="Last name" name="lastName" error={e.lastName}>
          {(a) => <input {...a} name="lastName" defaultValue={c.last_name ?? ""} autoComplete="off" className={inputClass} />}
        </Field>
        <Field label="Job title" name="jobTitle" error={e.jobTitle}>
          {(a) => <input {...a} name="jobTitle" defaultValue={c.job_title ?? ""} className={inputClass} />}
        </Field>
        <Field label="Company" name="companyId" error={e.companyId} hint="A customer belongs to one company at a time.">
          {(a) => (
            <select {...a} name="companyId" defaultValue={c.company_id ?? ""} className={selectClass}>
              <option value="">No company</option>
              {props.companies.map((co) => (
                <option key={co.id} value={co.id}>{co.name}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Email" name="email" error={e.email}>
          {(a) => <input {...a} name="email" type="email" inputMode="email" defaultValue={c.email ?? ""} autoComplete="off" className={inputClass} />}
        </Field>
        <Field label="Phone" name="phone" error={e.phone}>
          {(a) => <input {...a} name="phone" type="tel" inputMode="tel" defaultValue={c.phone ?? ""} autoComplete="off" className={inputClass} />}
        </Field>
        <div className="md:col-span-2">
          <Field label="Notes" name="notes" error={e.notes}>
            {(a) => <textarea {...a} name="notes" rows={4} defaultValue={c.notes ?? ""} className={`${inputClass} py-3`} />}
          </Field>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <SubmitButton>{c.id ? "Save changes" : "Create customer"}</SubmitButton>
        <ButtonLink href={props.cancelHref} variant="secondary">Cancel</ButtonLink>
      </div>
    </form>
  );
}
