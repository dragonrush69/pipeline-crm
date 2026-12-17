import { cn } from "@/lib/utils";

// Shared style strings, usable from both server and browser code (D-013, F-063).

export const inputClass =
  "block min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 shadow-xs " +
  "placeholder:text-slate-500 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 aria-invalid:border-red-600";

export function buttonClass(variant: "primary" | "secondary" | "danger" = "primary") {
  return cn(
    "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition-colors disabled:opacity-60",
    variant === "primary" && "bg-slate-900 text-white hover:bg-slate-800",
    variant === "secondary" && "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50",
    variant === "danger" && "border border-red-200 bg-white text-red-700 hover:bg-red-50",
  );
}

/** Dropdowns: Safari ignores min-height on native selects, so draw our own arrow and set a real height (F-063). */
export const selectClass =
  `${inputClass} h-12 appearance-none bg-no-repeat pr-11 bg-[length:20px] bg-[position:right_14px_center] ` +
  "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23475569' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")]";
