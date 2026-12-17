import { cn } from "@/lib/utils";
import { LEAD_STATUS_LABEL, type LeadStatus } from "@/lib/domain/leads";

/** F-015: Prospect or Customer. */
export function PartyBadge({ type, className }: { type: string; className?: string }) {
  const customer = type === "customer";
  return (
    <span
      data-testid="party-badge"
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-semibold",
        customer ? "bg-emerald-100 text-emerald-900" : "bg-sky-100 text-sky-900",
        className,
      )}
    >
      {customer ? "Customer" : "Prospect"}
    </span>
  );
}

const STATUS_STYLE: Record<LeadStatus, string> = {
  new: "bg-violet-100 text-violet-900",
  contacted: "bg-amber-100 text-amber-900",
  qualified: "bg-emerald-100 text-emerald-900",
  unqualified: "bg-slate-200 text-slate-700",
};

/** F-011. */
export function LeadStatusBadge({ status }: { status: LeadStatus }) {
  return (
    <span data-testid="lead-status-badge" className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-semibold", STATUS_STYLE[status])}>
      {LEAD_STATUS_LABEL[status]}
    </span>
  );
}
