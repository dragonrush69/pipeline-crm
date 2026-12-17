"use client";

import Link from "next/link";
import { useId } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonClass, inputClass, selectClass } from "./styles";

export { buttonClass, inputClass, selectClass };

// Shared building blocks that follow the design reference (D-013) and touch rules (F-063).

export function Field(props: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children: (a11y: { id: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) => React.ReactNode;
}) {
  // Unique per field, so two forms on one page (e.g. a sales step task and the next step) never clash.
  const id = `f-${props.name}-${useId().replace(/[^\w-]/g, "")}`;
  const describedBy = props.error ? `${id}-error` : props.hint ? `${id}-hint` : undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-slate-700">
        {props.label}
      </label>
      {props.children({ id, "aria-invalid": props.error ? true : undefined, "aria-describedby": describedBy })}
      {props.error ? (
        <p id={`${id}-error`} className="text-sm font-medium text-red-700">
          {props.error}
        </p>
      ) : props.hint ? (
        <p id={`${id}-hint`} className="text-sm text-slate-500">
          {props.hint}
        </p>
      ) : null}
    </div>
  );
}

export function SubmitButton({ children, variant = "primary", className }: { children: React.ReactNode; variant?: "primary" | "secondary" | "danger"; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={cn(buttonClass(variant), className)}>
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function ButtonLink({ href, children, variant = "primary" }: { href: string; children: React.ReactNode; variant?: "primary" | "secondary" }) {
  return (
    <Link href={href} className={buttonClass(variant)}>
      {children}
    </Link>
  );
}

export function FormMessage({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
      {message}
    </p>
  );
}

/**
 * After a form comes back with an error, React resets its fields to their default values.
 * The server action returns what was typed (`values`) so the defaults become the typed values.
 */
export function keep(state: { values?: Record<string, string> }) {
  return (field: string, fallback?: string | null) => state.values?.[field] ?? fallback ?? "";
}
