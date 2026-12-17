"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Field, inputClass, selectClass } from "./ui-kit";
import type { Duplicate, Option, SalesPerson } from "@/lib/data";

const ROLE: Record<string, string> = { rep: "Sales Rep", manager: "Sales Manager" };

/** F-025: Sales Contact picker. Reps see themselves; managers and admins choose. */
export function SalesContactField(props: {
  value: string;
  error?: string;
  hint: string;
  salesPeople: SalesPerson[];
  choose: boolean;
  currentName: string;
}) {
  const known = props.salesPeople.some((p) => p.id === props.value);
  return (
    <Field label="Sales Contact" name="ownerId" error={props.error} hint={props.hint}>
      {(a) =>
        props.choose ? (
          <select {...a} name="ownerId" defaultValue={props.value} className={selectClass}>
            {!props.value && <option value="">Me</option>}
            {props.value && !known && <option value={props.value}>{props.currentName}</option>}
            {props.salesPeople.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name ?? p.email} · {ROLE[p.role] ?? p.role}
              </option>
            ))}
          </select>
        ) : (
          <input {...a} readOnly value={props.currentName} className={`${inputClass} bg-slate-50 text-slate-600`} />
        )
      }
    </Field>
  );
}

/** F-070 / F-072: a dropdown from an admin-managed list. */
export function OptionField(props: { label: string; name: string; value: string; error?: string; hint?: string; options: Option[]; empty: string }) {
  return (
    <Field label={props.label} name={props.name} error={props.error} hint={props.hint}>
      {(a) => (
        <select {...a} name={props.name} defaultValue={props.value} className={selectClass}>
          <option value="">{props.empty}</option>
          {props.options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
              {o.is_active ? "" : " (retired)"}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

/** F-013: someone with this email is already in the CRM. The user can still save. */
export function DuplicateWarning({ duplicates }: { duplicates?: Duplicate[] }) {
  if (!duplicates?.length) return null;
  return (
    <div role="alert" data-testid="duplicate-warning" className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
      <p className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="size-5 shrink-0" aria-hidden /> Someone with this email is already in the CRM
      </p>
      <ul className="space-y-1">
        {duplicates.map((d) => (
          <li key={d.id}>
            {d.can_open ? (
              <Link href={`/contacts/view?id=${d.id}`} className="inline-flex min-h-11 items-center font-semibold underline">
                {d.full_name}
              </Link>
            ) : (
              <span className="font-semibold">{d.full_name}</span>
            )}{" "}
            <span className="text-amber-900">· Sales Contact: {d.owner_name}</span>
          </li>
        ))}
      </ul>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
        <input type="checkbox" name="confirmDuplicate" value="yes" className="size-6 accent-slate-900" />
        It&apos;s a different person. Save anyway.
      </label>
    </div>
  );
}
