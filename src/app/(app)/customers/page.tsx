import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { Empty, PageHeader } from "@/components/page";
import { ButtonLink } from "@/components/ui-kit";
import { inputClass } from "@/components/styles";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { personName, searchTerm } from "@/lib/domain/records";

export const metadata = { title: "Customers · Pipeline CRM" };

interface Row {
  id: string;
  first_name: string;
  last_name: string;
  job_title: string | null;
  email: string | null;
  phone: string | null;
  company: { id: string; name: string } | null;
}

/** F-021: the Customers list, searchable by name, email or company. */
export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = (await getCurrentUser())!;
  const { q } = await searchParams;
  const term = searchTerm(q);
  const supabase = await createClient();

  let query = supabase
    .from("contacts")
    .select("id, first_name, last_name, job_title, email, phone, company:companies!contacts_company_id_fkey(id, name)")
    .is("deleted_at", null)
    .order("first_name")
    .limit(500);
  if (term) {
    const { data: matches } = await supabase.from("companies").select("id").ilike("name", `%${term}%`).limit(100);
    const ids = (matches ?? []).map((m) => m.id);
    const like = `%${term}%`;
    query = query.or(
      [`first_name.ilike.${like}`, `last_name.ilike.${like}`, `email.ilike.${like}`, ...(ids.length ? [`company_id.in.(${ids.join(",")})`] : [])].join(","),
    );
  }
  const { data } = await query;
  const rows = (data ?? []) as unknown as Row[];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        subtitle={`${rows.length} ${rows.length === 1 ? "customer" : "customers"}`}
        action={user.role !== "viewer" && <ButtonLink href="/customers/new"><Plus className="size-5" aria-hidden /> New customer</ButtonLink>}
      />
      <form role="search" className="relative">
        <label htmlFor="q" className="sr-only">Search customers</label>
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-slate-500" aria-hidden />
        <input id="q" name="q" type="search" defaultValue={term} placeholder="Search by name, email or company" className={`${inputClass} pl-12`} />
      </form>

      {rows.length === 0 ? (
        <Empty>{term ? `No customers match "${term}".` : "No customers yet."}</Empty>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block">
            <table className="w-full text-left">
              <thead className="border-b border-slate-200 bg-slate-50 text-sm text-slate-600">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold">Name</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Company</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Email</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Phone</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-5 py-2">
                      <Link href={`/customers/${r.id}`} className="flex min-h-11 flex-col justify-center font-semibold text-slate-900 hover:underline">
                        {personName(r)}
                        {r.job_title && <span className="text-sm font-normal text-slate-500">{r.job_title}</span>}
                      </Link>
                    </td>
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
                <Link href={`/customers/${r.id}`} className="block rounded-2xl border border-slate-200 bg-white p-5 active:bg-slate-50">
                  <p className="text-lg font-semibold text-slate-900">{personName(r)}</p>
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
