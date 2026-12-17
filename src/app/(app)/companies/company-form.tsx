"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton, ButtonLink, inputClass, selectClass } from "@/components/ui-kit";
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

const ROLE: Record<string, string> = { rep: "Sales Rep", manager: "Sales Manager" };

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
  const ownerKnown = props.salesPeople.some((p) => p.id === c.owner_id);

  return (
    <form action={action} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 md:p-8" noValidate>
      {c.id && <input type="hidden" name="id" value={c.id} />}
      <FormMessage message={state.message} />

      <div className="grid gap-5 md:grid-cols-2">
        <div className="md:col-span-2">
          <Field label="Company name" name="name" error={e.name}>
            {(a) => <input {...a} name="name" defaultValue={c.name ?? ""} autoComplete="organization" className={inputClass} />}
          </Field>
        </div>
        <Field label="Company size" name="sizeId" error={e.sizeId} hint="Number of people. Admins manage this list.">
          {(a) => (
            <select {...a} name="sizeId" defaultValue={c.size_id ?? ""} className={selectClass}>
              <option value="">Not set</option>
              {props.sizes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                  {s.is_active ? "" : " (retired)"}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Sales Contact" name="ownerId" error={e.ownerId} hint="The sales person responsible for this company.">
          {(a) =>
            props.chooseSalesContact ? (
              <select {...a} name="ownerId" defaultValue={c.owner_id ?? ""} className={selectClass}>
                {!c.owner_id && <option value="">Me</option>}
                {c.owner_id && !ownerKnown && <option value={c.owner_id}>{props.currentSalesContact}</option>}
                {props.salesPeople.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name ?? p.email} · {ROLE[p.role] ?? p.role}
                  </option>
                ))}
              </select>
            ) : (
              <input {...a} readOnly value={props.currentSalesContact} className={`${inputClass} bg-slate-50 text-slate-600`} />
            )
          }
        </Field>
        <Field label="Website" name="website" error={e.website}>
          {(a) => <input {...a} name="website" type="url" inputMode="url" defaultValue={c.website ?? ""} placeholder="acme.com" className={inputClass} />}
        </Field>
        <Field label="Industry" name="industry" error={e.industry}>
          {(a) => <input {...a} name="industry" defaultValue={c.industry ?? ""} className={inputClass} />}
        </Field>
        <div className="md:col-span-2">
          <Field label="Address" name="address" error={e.address}>
            {(a) => <textarea {...a} name="address" rows={3} defaultValue={c.address ?? ""} autoComplete="street-address" className={`${inputClass} py-3`} />}
          </Field>
        </div>
        <div className="md:col-span-2">
          <Field label="Notes" name="notes" error={e.notes}>
            {(a) => <textarea {...a} name="notes" rows={4} defaultValue={c.notes ?? ""} className={`${inputClass} py-3`} />}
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
