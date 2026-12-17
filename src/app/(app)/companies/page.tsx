"use client";

import { clientPage } from "@/lib/runtime";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { Empty, PageHeader } from "@/components/page";
import { ButtonLink } from "@/components/ui-kit";
import { PartyBadge } from "@/components/badges";
import { inputClass } from "@/components/styles";
import { createClient, getCurrentUser } from "@/lib/supabase/client";
import { personName, searchTerm } from "@/lib/domain/records";

interface Row {
  id: string;
  name: string;
  type: string;
  industry: string | null;
  size: { label: string } | null;
  owner: { full_name: string | null; email: string } | null;
  primary: { first_name: string; last_name: string } | null;
  contacts: { count: number }[];
}

/** F-020: the Companies list. */
async function CompaniesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = (await getCurrentUser())!;
  const { q } = await searchParams;
  const term = searchTerm(q);
  const supabase = await createClient();
  let query = supabase
    .from("companies")
    .select(
      "id, name, type, industry, size:option_values(label), owner:profiles!companies_owner_id_fkey(full_name, email), " +
        "primary:contacts!companies_primary_contact_id_fkey(first_name, last_name), contacts:contacts!contacts_company_id_fkey(count)",
    )
    .is("deleted_at", null)
    .is("contacts.deleted_at", null)
    .order("name")
    .limit(500);
  if (term) query = query.ilike("name", `%${term}%`);
  const { data } = await query;
  const rows = (data ?? []) as unknown as Row[];
  const canCreate = user.role !== "viewer";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Companies"
        subtitle={`${rows.length} ${rows.length === 1 ? "company" : "companies"}`}
        action={canCreate && <ButtonLink href="/companies/new"><Plus className="size-5" aria-hidden /> New company</ButtonLink>}
      />

      <form role="search" className="relative">
        <label htmlFor="q" className="sr-only">Search companies</label>
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate-500" aria-hidden />
        <input id="q" name="q" type="search" defaultValue={term} placeholder="Search by company name" className={`${inputClass} pl-12`} />
      </form>

      {rows.length === 0 ? (
        <Empty>{term ? `No companies match "${term}".` : "No companies yet."}</Empty>
      ) : (
        <>
          {/* Laptop and iPad: table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block">
            <table className="w-full text-left">
              <thead className="border-b border-slate-200 bg-slate-50 text-sm text-slate-600">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">Company</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Type</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Size</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Sales Contact</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Primary contact</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">Contacts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-5 py-2">
                      <Link href={`/companies/view?id=${r.id}`} className="flex min-h-11 flex-col justify-center font-semibold text-slate-900 hover:underline">
                        {r.name}
                        {r.industry && <span className="text-sm font-normal text-slate-500">{r.industry}</span>}
                      </Link>
                    </td>
                    <td className="px-5 py-2"><PartyBadge type={r.type} /></td>
                    <td className="px-5 py-2 text-slate-700">{r.size?.label ?? "—"}</td>
                    <td className="px-5 py-2 text-slate-700">{r.owner?.full_name ?? r.owner?.email ?? "—"}</td>
                    <td className="px-5 py-2 text-slate-700">{personName(r.primary) || "—"}</td>
                    <td className="px-5 py-2 text-right text-slate-700">{r.contacts?.[0]?.count ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone: cards */}
          <ul className="space-y-3 md:hidden">
            {rows.map((r) => (
              <li key={r.id}>
                <Link href={`/companies/view?id=${r.id}`} className="block rounded-2xl border border-slate-200 bg-white p-5 active:bg-slate-50">
                  <p className="flex items-start justify-between gap-3 text-lg font-semibold text-slate-900">{r.name} <PartyBadge type={r.type} className="shrink-0" /></p>
                  <p className="mt-1 text-sm text-slate-600">
                    {[r.size?.label && `${r.size.label} people`, r.industry].filter(Boolean).join(" · ") || "No size set"}
                  </p>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <dt className="text-slate-500">Sales Contact</dt>
                      <dd className="font-medium text-slate-800">{r.owner?.full_name ?? r.owner?.email ?? "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Primary contact</dt>
                      <dd className="font-medium text-slate-800">{personName(r.primary) || "—"}</dd>
                    </div>
                  </dl>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export default clientPage(CompaniesPage, "Companies");
