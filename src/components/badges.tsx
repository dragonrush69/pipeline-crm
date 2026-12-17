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

const CONFIDENCE_STYLE = { high: "bg-emerald-100 text-emerald-900", medium: "bg-amber-100 text-amber-900", low: "bg-red-100 text-red-900" } as const;

/** F-037: how sure we are the deal closes by its date. */
export function ConfidenceBadge({ confidence, compact }: { confidence: "high" | "medium" | "low"; compact?: boolean }) {
  const label = { high: "High", medium: "Medium", low: "Low" }[confidence];
  return (
    <span data-testid="confidence-badge" className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold", CONFIDENCE_STYLE[confidence])}>
      {compact ? label : `${label} confidence`}
    </span>
  );
}

/** F-037 / F-044: why a deal needs attention. */
export function DealFlag({ flag }: { flag: "overdue" | "slipping" | "cold" }) {
  const style = { overdue: "bg-red-100 text-red-900", slipping: "bg-orange-100 text-orange-900", cold: "bg-sky-100 text-sky-900" }[flag];
  const label = { overdue: "Past close date", slipping: "Slipping", cold: "Going cold" }[flag];
  return (
    <span data-testid={`flag-${flag}`} className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold", style)}>
      {label}
    </span>
  );
}

/** F-030: the stage a deal is in. */
export function StageBadge({ name, kind }: { name: string; kind: "open" | "won" | "lost" }) {
  const style = kind === "won" ? "bg-emerald-100 text-emerald-900" : kind === "lost" ? "bg-slate-200 text-slate-700" : "bg-indigo-100 text-indigo-900";
  return <span data-testid="stage-badge" className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-semibold", style)}>{name}</span>;
}
