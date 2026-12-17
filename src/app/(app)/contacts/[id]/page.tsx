import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, Mail, Pencil, Phone, Star } from "lucide-react";
import { Card, Notice, PageHeader } from "@/components/page";
import { ButtonLink, FormMessage, SubmitButton } from "@/components/ui-kit";
import { LeadStatusBadge, PartyBadge } from "@/components/badges";
import { PartyTypeForm } from "@/components/party-type-form";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { UUID, canEdit, getOptions } from "@/lib/data";
import { personName } from "@/lib/domain/records";
import type { LeadStatus } from "@/lib/domain/leads";
import { unlinkContact } from "../../companies/actions";
import { LeadStatusCard } from "./lead-status";
import { TRACKING_MESSAGES, TrackingSection } from "@/components/tracking/tracking-section";
import { DealsCard } from "@/components/deals-card";

export const metadata = { title: "Contact · Pipeline CRM" };

const MESSAGES: Record<string, string> = {
  created: "Contact created.",
  saved: "Changes saved.",
  unlinked: "Unlinked from the company. The contact record is kept.",
  lead: "Lead added.",
  status: "Lead status updated.",
  type: "Prospect / Customer updated.",
  ...TRACKING_MESSAGES,
};

/** F-021 / F-023: the contact page. */
export default async function ContactPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string; log?: string; next?: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { ok, error, log, next } = await searchParams;
  const user = (await getCurrentUser())!;
  const supabase = await createClient();
  const { data: c } = await supabase
    .from("contacts")
    .select(
      "id, first_name, last_name, job_title, email, phone, notes, owner_id, team_id, company_id, type, lead_status, lead_status_changed_at, unqualified_notes, company:companies!contacts_company_id_fkey(id, name, primary_contact_id), owner:profiles!contacts_owner_id_fkey(full_name, email), source:option_values!contacts_source_id_fkey(label), reason:option_values!contacts_unqualified_reason_id_fkey(label)",
    )
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!c) notFound();
  const editable = canEdit(user, c);
  const leadStatus = c.lead_status as LeadStatus | null;
  const reasons = leadStatus && editable ? await getOptions(supabase, "unqualified_reason") : [];
  const source = (c.source as unknown as { label: string } | null)?.label;
  const reason = (c.reason as unknown as { label: string } | null)?.label ?? null;
  const company = c.company as unknown as { id: string; name: string; primary_contact_id: string | null } | null;
  const owner = c.owner as unknown as { full_name: string | null; email: string } | null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={personName(c)}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <PartyBadge type={c.type} />
            {leadStatus && <LeadStatusBadge status={leadStatus} />}
            {[c.job_title, company?.name].filter(Boolean).join(" · ")}
          </span>
        }
        back={leadStatus ? { href: `/leads?status=${leadStatus}`, label: "Leads" } : { href: "/contacts", label: "Contacts" }}
        action={editable && <ButtonLink href={`/contacts/${id}/edit`} variant="secondary"><Pencil className="size-4" aria-hidden /> Edit</ButtonLink>}
      />
      {ok && MESSAGES[ok] && <Notice>{MESSAGES[ok]}</Notice>}
      <FormMessage message={error} />

      {leadStatus && (
        <LeadStatusCard
          id={c.id}
          status={leadStatus}
          changedAt={c.lead_status_changed_at}
          reason={reason}
          reasonNotes={c.unqualified_notes}
          reasons={reasons}
          editable={editable}
        />
      )}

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
              <dt className="text-sm font-medium text-slate-500">Sales Contact</dt>
              <dd>{owner?.full_name ?? owner?.email ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">Source</dt>
              <dd>{source ?? "—"}</dd>
            </div>
            {c.notes && (
              <div>
                <dt className="text-sm font-medium text-slate-500">Notes</dt>
                <dd className="whitespace-pre-line">{c.notes}</dd>
              </div>
            )}
          </dl>
          {user.role === "admin" && <PartyTypeForm table="contacts" id={c.id} type={c.type} />}
        </Card>

        <Card title="Company">
          {company ? (
            <div className="space-y-4">
              <Link href={`/companies/${company.id}`} className="flex min-h-11 items-center gap-2 text-lg font-semibold text-slate-900 hover:underline">
                <Building2 className="size-5" aria-hidden /> {company.name}
              </Link>
              {company.primary_contact_id === c.id && (
                <p className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-sm font-semibold text-amber-900">
                  <Star className="size-3.5 fill-current" aria-hidden /> Primary contact
                </p>
              )}
              {editable && (
                <form action={unlinkContact}>
                  <input type="hidden" name="companyId" value={company.id} />
                  <input type="hidden" name="contactId" value={c.id} />
                  <input type="hidden" name="returnTo" value={`/contacts/${c.id}`} />
                  <SubmitButton variant="danger">Unlink from {company.name}</SubmitButton>
                </form>
              )}
            </div>
          ) : (
            <p className="text-slate-500">Not linked to a company. {editable && "Edit the contact or use a company page to link them."}</p>
          )}
        </Card>
      </div>

      <DealsCard contactId={c.id} />

      <TrackingSection
        user={user}
        contactId={c.id}
        returnTo={`/contacts/${c.id}`}
        name={personName(c)}
        editable={editable}
        log={log}
        next={next}
      />
    </div>
  );
}
