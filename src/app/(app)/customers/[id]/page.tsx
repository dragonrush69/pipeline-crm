import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, Mail, Pencil, Phone, Star } from "lucide-react";
import { Card, Notice, PageHeader } from "@/components/page";
import { ButtonLink, SubmitButton } from "@/components/ui-kit";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { UUID, canEdit } from "@/lib/data";
import { personName } from "@/lib/domain/records";
import { unlinkCustomer } from "../../companies/actions";

export const metadata = { title: "Customer · Pipeline CRM" };

const MESSAGES: Record<string, string> = { created: "Customer created.", saved: "Changes saved.", unlinked: "Unlinked from the company. The customer record is kept." };

/** F-021 / F-023: the customer page. */
export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { ok } = await searchParams;
  const user = (await getCurrentUser())!;
  const supabase = await createClient();
  const { data: c } = await supabase
    .from("contacts")
    .select("id, first_name, last_name, job_title, email, phone, notes, owner_id, team_id, company_id, company:companies!contacts_company_id_fkey(id, name, primary_contact_id), owner:profiles!contacts_owner_id_fkey(full_name, email)")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!c) notFound();
  const editable = canEdit(user, c);
  const company = c.company as unknown as { id: string; name: string; primary_contact_id: string | null } | null;
  const owner = c.owner as unknown as { full_name: string | null; email: string } | null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={personName(c)}
        subtitle={[c.job_title, company?.name].filter(Boolean).join(" · ") || undefined}
        back={{ href: "/customers", label: "Customers" }}
        action={editable && <ButtonLink href={`/customers/${id}/edit`} variant="secondary"><Pencil className="size-4" aria-hidden /> Edit</ButtonLink>}
      />
      {ok && MESSAGES[ok] && <Notice>{MESSAGES[ok]}</Notice>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Contact details">
          <dl className="space-y-4">
            <div>
              <dt className="text-sm font-medium text-slate-500">Email</dt>
              <dd>{c.email ? <a href={`mailto:${c.email}`} className="inline-flex min-h-11 items-center gap-2 underline"><Mail className="size-4" aria-hidden />{c.email}</a> : "—"}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">Phone</dt>
              <dd>{c.phone ? <a href={`tel:${c.phone}`} className="inline-flex min-h-11 items-center gap-2 underline"><Phone className="size-4" aria-hidden />{c.phone}</a> : "—"}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">Record owner</dt>
              <dd>{owner?.full_name ?? owner?.email ?? "—"}</dd>
            </div>
            {c.notes && (
              <div>
                <dt className="text-sm font-medium text-slate-500">Notes</dt>
                <dd className="whitespace-pre-line">{c.notes}</dd>
              </div>
            )}
          </dl>
        </Card>

        <Card title="Company">
          {company ? (
            <div className="space-y-4">
              <Link href={`/companies/${company.id}`} className="flex min-h-11 items-center gap-2 text-lg font-semibold text-slate-900 hover:underline">
                <Building2 className="size-5" aria-hidden /> {company.name}
              </Link>
              {company.primary_contact_id === c.id && (
                <p className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-sm font-semibold text-amber-900">
                  <Star className="size-3.5 fill-current" aria-hidden /> Primary customer
                </p>
              )}
              {editable && (
                <form action={unlinkCustomer}>
                  <input type="hidden" name="companyId" value={company.id} />
                  <input type="hidden" name="contactId" value={c.id} />
                  <input type="hidden" name="returnTo" value={`/customers/${c.id}`} />
                  <SubmitButton variant="danger">Unlink from {company.name}</SubmitButton>
                </form>
              )}
            </div>
          ) : (
            <p className="text-slate-500">Not linked to a company. {editable && "Edit the customer or use a company page to link them."}</p>
          )}
        </Card>
      </div>
    </div>
  );
}
