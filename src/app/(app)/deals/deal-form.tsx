"use client";

import { useActionState, useState } from "react";
import { ButtonLink, Field, FormMessage, SubmitButton, inputClass, keep, selectClass } from "@/components/ui-kit";
import { SalesContactField } from "@/components/record-fields";
import type { SalesPerson } from "@/lib/data";
import { CONFIDENCE, CONFIDENCE_HINT, CONFIDENCE_LABEL } from "@/lib/domain/pipeline";
import type { FormState } from "../companies/actions";
import { openDealFromLead, saveDeal } from "./actions";

export interface DealFormValues {
  id?: string;
  name?: string;
  value?: number;
  company_id?: string | null;
  contact_id?: string | null;
  expected_close_date?: string | null;
  close_confidence?: string;
  owner_id?: string;
  notes?: string | null;
}
type Contact = { id: string; name: string; company_id: string | null };

/** F-037: High / Medium / Low as big radio buttons. */
export function ConfidencePicker({ value, error }: { value: string; error?: string }) {
  return (
    <fieldset aria-describedby={error ? "confidence-error" : undefined}>
      <legend className="mb-1.5 block text-sm font-semibold text-slate-700">Confidence in the close date</legend>
      <div className="grid grid-cols-3 gap-2">
        {CONFIDENCE.map((c) => (
          <label key={c} className="relative">
            <input type="radio" name="confidence" value={c} defaultChecked={value === c} className="peer sr-only" />
            <span
              className="flex min-h-12 cursor-pointer flex-col items-center justify-center rounded-xl border border-slate-300 bg-white px-2 py-1 text-center font-semibold text-slate-700 peer-checked:border-slate-900 peer-checked:bg-slate-900 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-slate-900/30"
              title={CONFIDENCE_HINT[c]}
            >
              {CONFIDENCE_LABEL[c]}
            </span>
          </label>
        ))}
      </div>
      {error ? (
        <p id="confidence-error" className="mt-1.5 text-sm font-medium text-red-700">{error}</p>
      ) : (
        <p className="mt-1.5 text-sm text-slate-500">How sure are you it closes by this date? Update it as you get closer.</p>
      )}
    </fieldset>
  );
}

/** F-031: create or edit a deal. */
export function DealForm(props: {
  deal?: DealFormValues;
  companies: { id: string; name: string }[];
  contacts: Contact[];
  salesPeople: SalesPerson[];
  chooseSalesContact: boolean;
  currentSalesContact: string;
  cancelHref: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(saveDeal, {});
  const d = props.deal ?? {};
  const e = state.errors ?? {};
  const v = keep(state);
  const [companyId, setCompanyId] = useState(v("companyId", d.company_id));
  const contacts = props.contacts.filter((c) => !companyId || c.company_id === companyId);
  return (
    <form action={action} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 md:p-8" noValidate data-testid="deal-form">
      {d.id && <input type="hidden" name="id" value={d.id} />}
      <FormMessage message={state.message} />
      <div className="grid gap-5 md:grid-cols-2">
        <div className="md:col-span-2">
          <Field label="Deal name" name="name" error={e.name} hint="e.g. Acme fleet tracking">
            {(a) => <input {...a} name="name" defaultValue={v("name", d.name)} autoComplete="off" className={inputClass} />}
          </Field>
        </div>
        <Field label="Company" name="companyId" error={e.companyId}>
          {(a) => (
            <select {...a} name="companyId" value={companyId} onChange={(ev) => setCompanyId(ev.target.value)} className={selectClass}>
              <option value="">Pick a company</option>
              {props.companies.map((co) => (
                <option key={co.id} value={co.id}>{co.name}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Main contact" name="contactId" error={e.contactId} hint={companyId ? "People at this company." : undefined}>
          {(a) => (
            <select {...a} name="contactId" key={companyId} defaultValue={contacts.some((c) => c.id === v("contactId", d.contact_id)) ? v("contactId", d.contact_id) : ""} className={selectClass}>
              <option value="">No contact yet</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Value (USD)" name="value" error={e.value}>
          {(a) => <input {...a} name="value" inputMode="decimal" defaultValue={v("value", d.value != null ? String(d.value) : "")} placeholder="0" className={inputClass} />}
        </Field>
        <Field label="Expected close date" name="expectedClose" error={e.expectedClose} hint="When you expect it to be signed.">
          {(a) => <input {...a} name="expectedClose" type="date" defaultValue={v("expectedClose", d.expected_close_date)} className={inputClass} />}
        </Field>
        <div className="md:col-span-2">
          <ConfidencePicker value={v("confidence", d.close_confidence ?? "medium")} error={e.confidence} />
        </div>
        <SalesContactField
          value={v("ownerId", d.owner_id)}
          error={e.ownerId}
          hint="The sales person responsible for this deal."
          salesPeople={props.salesPeople}
          choose={props.chooseSalesContact}
          currentName={props.currentSalesContact}
        />
        <div className="md:col-span-2">
          <Field label="Notes" name="notes" error={e.notes}>
            {(a) => <textarea {...a} name="notes" rows={4} defaultValue={v("notes", d.notes)} className={`${inputClass} py-3`} />}
          </Field>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <SubmitButton>{d.id ? "Save changes" : "Create deal"}</SubmitButton>
        <ButtonLink href={props.cancelHref} variant="secondary">Cancel</ButtonLink>
      </div>
    </form>
  );
}

/** F-012: open a deal from a qualified lead. */
export function OpenDealForm(props: {
  lead: { id: string; name: string; company: { id: string; name: string } | null };
  defaultName: string;
  companies: { id: string; name: string }[];
  salesPeople: SalesPerson[];
  chooseSalesContact: boolean;
  currentSalesContact: string;
  ownerId: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(openDealFromLead, {});
  const e = state.errors ?? {};
  const v = keep(state);
  return (
    <form action={action} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 md:p-8" noValidate data-testid="open-deal-form">
      <input type="hidden" name="leadId" value={props.lead.id} />
      <FormMessage message={state.message} />
      <p className="rounded-xl bg-emerald-50 px-4 py-3 text-emerald-900">
        {props.lead.name} will leave the Leads list and become this deal&apos;s main contact. They stay a Prospect until the deal is won.
      </p>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="md:col-span-2">
          <Field label="Deal name" name="name" error={e.name}>
            {(a) => <input {...a} name="name" defaultValue={v("name", props.defaultName)} autoComplete="off" className={inputClass} />}
          </Field>
        </div>
        {props.lead.company ? (
          <Field label="Company" name="companyShown">
            {(a) => <input {...a} readOnly value={props.lead.company!.name} className={`${inputClass} bg-slate-50 text-slate-600`} />}
          </Field>
        ) : (
          <Field label="Company" name="companyId" error={e.companyId} hint="The lead will be linked to this company.">
            {(a) => (
              <select {...a} name="companyId" defaultValue={v("companyId")} className={selectClass}>
                <option value="">Pick a company</option>
                {props.companies.map((co) => (
                  <option key={co.id} value={co.id}>{co.name}</option>
                ))}
              </select>
            )}
          </Field>
        )}
        <Field label="Value (USD)" name="value" error={e.value} hint="A rough figure is fine.">
          {(a) => <input {...a} name="value" inputMode="decimal" defaultValue={v("value")} placeholder="0" className={inputClass} />}
        </Field>
        <Field label="Expected close date" name="expectedClose" error={e.expectedClose}>
          {(a) => <input {...a} name="expectedClose" type="date" defaultValue={v("expectedClose")} className={inputClass} />}
        </Field>
        <SalesContactField
          value={v("ownerId", props.ownerId)}
          error={e.ownerId}
          hint="Starts as the lead's Sales Contact."
          salesPeople={props.salesPeople}
          choose={props.chooseSalesContact}
          currentName={props.currentSalesContact}
        />
      </div>
      <div className="flex flex-wrap gap-3">
        <SubmitButton>Open deal</SubmitButton>
        <ButtonLink href={`/contacts/view?id=${props.lead.id}`} variant="secondary">Cancel</ButtonLink>
      </div>
    </form>
  );
}
