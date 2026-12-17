"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton, ButtonLink, inputClass, keep } from "@/components/ui-kit";
import { OptionField, SalesContactField } from "@/components/record-fields";
import { saveCompany, type FormState } from "./actions";
import type { Option, SalesPerson } from "@/lib/data";

export interface CompanyFormValues {
  id?: string;
  name?: string;
  website?: string | null;
  industry?: string | null;
  size_id?: string | null;
  address?: string | null;
  notes?: string | null;
  owner_id?: string;
}

/** F-020 / F-025 / F-070. */
export function CompanyForm(props: {
  company?: CompanyFormValues;
  sizes: Option[];
  salesPeople: SalesPerson[];
  chooseSalesContact: boolean;
  currentSalesContact: string;
  cancelHref: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(saveCompany, {});
  const c = props.company ?? {};
  const e = state.errors ?? {};
  const v = keep(state);

  return (
    <form action={action} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 md:p-8" noValidate>
      {c.id && <input type="hidden" name="id" value={c.id} />}
      <FormMessage message={state.message} />

      <div className="grid gap-5 md:grid-cols-2">
        <div className="md:col-span-2">
          <Field label="Company name" name="name" error={e.name}>
            {(a) => <input {...a} name="name" defaultValue={v("name", c.name)} autoComplete="organization" className={inputClass} />}
          </Field>
        </div>
        <OptionField label="Company size" name="sizeId" value={v("sizeId", c.size_id)} error={e.sizeId} hint="Number of people. Admins manage this list." options={props.sizes} empty="Not set" />
        <SalesContactField
          value={v("ownerId", c.owner_id)}
          error={e.ownerId}
          hint="The sales person responsible for this company."
          salesPeople={props.salesPeople}
          choose={props.chooseSalesContact}
          currentName={props.currentSalesContact}
        />
        <Field label="Website" name="website" error={e.website}>
          {(a) => <input {...a} name="website" type="url" inputMode="url" defaultValue={v("website", c.website)} placeholder="acme.com" className={inputClass} />}
        </Field>
        <Field label="Industry" name="industry" error={e.industry}>
          {(a) => <input {...a} name="industry" defaultValue={v("industry", c.industry)} className={inputClass} />}
        </Field>
        <div className="md:col-span-2">
          <Field label="Address" name="address" error={e.address}>
            {(a) => <textarea {...a} name="address" rows={3} defaultValue={v("address", c.address)} autoComplete="street-address" className={`${inputClass} py-3`} />}
          </Field>
        </div>
        <div className="md:col-span-2">
          <Field label="Notes" name="notes" error={e.notes}>
            {(a) => <textarea {...a} name="notes" rows={4} defaultValue={v("notes", c.notes)} className={`${inputClass} py-3`} />}
          </Field>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <SubmitButton>{c.id ? "Save changes" : "Create company"}</SubmitButton>
        <ButtonLink href={props.cancelHref} variant="secondary">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
