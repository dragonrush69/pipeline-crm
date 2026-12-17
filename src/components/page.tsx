import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export function PageHeader(props: { title: string; subtitle?: React.ReactNode; action?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="rounded-3xl border border-slate-200 bg-white px-6 py-6 md:px-8">
      {props.back && (
        <Link href={props.back.href} className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
          <ChevronLeft className="size-4" aria-hidden /> {props.back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-tight break-words text-slate-900 md:text-4xl">{props.title}</h1>
          {props.subtitle && <p className="mt-1 text-lg text-slate-500">{props.subtitle}</p>}
        </div>
        {props.action}
      </div>
    </header>
  );
}

export function Card({ title, action, children }: { title?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-xl font-bold text-slate-900">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-slate-500">{children}</p>;
}

export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
      {children}
    </p>
  );
}
