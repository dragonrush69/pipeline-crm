"use client";

import { clientPage } from "@/lib/runtime";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { Empty, PageHeader } from "@/components/page";
import { ButtonLink } from "@/components/ui-kit";
import { PartyBadge } from "@/components/badges";
import { contactSearchFilter } from "@/lib/data";
import { cn } from "@/lib/utils";
import { inputClass } from "@/components/styles";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { personName, searchTerm } from "@/lib/domain/records";

interface Row {
  id: string;
  first_name: string;
  last_name: string;
  job_title: string | null;
  email: string | null;
  phone: string | null;
  type: string;
  company: { id: string; name: string } | null;
}

const TYPES = [
  { key: "", label: "All" },
  { key: "prospect", label: "Prospects" },
  { key: "customer", label: "Customers" },
] as const;

/** F-021 / F-015: the Contacts list, searchable by name, email or company, filtered by Prospect or Customer. */
async function ContactsPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string }> }) {
  const user = (await getCurrentUser())!;
  const { q, type: rawType } = await searchParams;
  const type = rawType === "prospect" || rawType === "customer" ? rawType : "";
  const term = searchTerm(q);
  const supabase = await createClient();

  let query = supabase
    .from("contacts")
    .select("id, first_name, last_name, job_title, email, phone, type, company:companies!contacts_company_id_fkey(id, name)")
    .is("deleted_at", null)
    .order("first_name")
    .limit(500);
  if (term) query = query.or(await contactSearchFilter(supabase, term));
  if (type) query = query.eq("type", type);
  const { data } = await query;
  const rows = (data ?? []) as unknown as Row[];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contacts"
        subtitle={`${rows.length} ${rows.length === 1 ? "contact" : "contacts"}`}
        action={user.role !== "viewer" && <ButtonLink href="/contacts/new"><Plus className="size-5" aria-hidden /> New contact</ButtonLink>}
      />
      <nav aria-label="Prospect or Customer" className="flex flex-wrap gap-2">
        {TYPES.map((t) => (
          <Link
            key={t.key}
            href={`/contacts?${new URLSearchParams({ ...(t.key && { type: t.key }), ...(term && { q: term }) })}`}
            aria-current={t.key === type ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full border px-4 font-semibold",
              t.key === type ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <form role="search" className="relative">
        {type && <input type="hidden" name="type" value={type} />}
        <label htmlFor="q" className="sr-only">Search contacts</label>
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate-500" aria-hidden />
        <input id="q" name="q" type="search" defaultValue={term} placeholder="Search by name, email or company" className={`${inputClass} pl-12`} />
      </form>

      {rows.length === 0 ? (
        <Empty>{term ? `No contacts match "${term}".` : "No contacts yet."}</Empty>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block">
            <table className="w-full text-left">
              <thead className="border-b border-slate-200 bg-slate-50 text-sm text-slate-600">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">Name</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Type</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Company</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Email</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Phone</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-5 py-2">
                      <Link href={`/contacts/view?id=${r.id}`} className="flex min-h-11 flex-col justify-center font-semibold text-slate-900 hover:underline">
                        {personName(r)}
                        {r.job_title && <span className="text-sm font-normal text-slate-500">{r.job_title}</span>}
                      </Link>
                    </td>
                    <td className="px-5 py-2"><PartyBadge type={r.type} /></td>
                    <td className="px-5 py-2 text-slate-700">{r.company?.name ?? "—"}</td>
                    <td className="px-5 py-2 text-slate-700">{r.email ?? "—"}</td>
                    <td className="px-5 py-2 text-slate-700">{r.phone ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-3 md:hidden">
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={`/contacts/view?id=${r.id}`} className="block rounded-2xl border border-slate-200 bg-white p-5 active:bg-slate-50">
                  <p className="flex items-start justify-between gap-3 text-lg font-semibold text-slate-900">{personName(r)} <PartyBadge type={r.type} className="shrink-0" /></p>
                  <p className="text-sm text-slate-600">{[r.job_title, r.company?.name].filter(Boolean).join(" · ") || "No company"}</p>
                  {r.email && <p className="mt-2 truncate text-sm text-slate-700">{r.email}</p>}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export default clientPage(ContactsPage, "Contacts");
