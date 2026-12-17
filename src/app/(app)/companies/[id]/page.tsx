import Link from "next/link";
import { notFound } from "next/navigation";
import { Globe, Mail, MapPin, Pencil, Phone, Star, UserPlus } from "lucide-react";
import { Card, Empty, Notice, PageHeader } from "@/components/page";
import { ButtonLink, FormMessage, SubmitButton } from "@/components/ui-kit";
import { selectClass } from "@/components/styles";
import { PartyBadge } from "@/components/badges";
import { PartyTypeForm } from "@/components/party-type-form";
import { TRACKING_MESSAGES, TrackingSection } from "@/components/tracking/tracking-section";
import { DealsCard } from "@/components/deals-card";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { UUID, canEdit } from "@/lib/data";
import { personName } from "@/lib/domain/records";
import { linkContact, setPrimaryContact, unlinkContact } from "../actions";

export const metadata = { title: "Company · Pipeline CRM" };

const MESSAGES: Record<string, string> = {
  type: "Prospect / Customer updated.",
  ...TRACKING_MESSAGES,
  created: "Company created.",
  saved: "Changes saved.",
  linked: "Contact linked.",
  unlinked: "Contact unlinked. Their record is kept.",
  primary: "Primary contact updated.",
  "primary-cleared": "Primary contact cleared.",
};

interface Contact { id: string; first_name: string; last_name: string; job_title: string | null; email: string | null; phone: string | null }
interface Linkable { id: string; first_name: string; last_name: string; email: string | null; company: { id: string; name: string } | null }

/** F-020 / F-023 / F-024 / F-025: the company page. */
export default async function CompanyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string; move?: string; log?: string; next?: string }>;
}) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { ok, error, move, log, next } = await searchParams;
  const user = (await getCurrentUser())!;
  const supabase = await createClient();

  const { data: company } = await supabase
    .from("companies")
    .select("id, name, type, website, industry, address, notes, owner_id, team_id, primary_contact_id, size:option_values(label), owner:profiles!companies_owner_id_fkey(full_name, email)")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!company) notFound();
  const editable = canEdit(user, company);

  const [{ data: contactRows }, { data: linkableRows }] = await Promise.all([
    supabase.from("contacts").select("id, first_name, last_name, job_title, email, phone").eq("company_id", id).is("deleted_at", null).order("first_name"),
    editable
      ? supabase
          .from("contacts")
          .select("id, first_name, last_name, email, company:companies!contacts_company_id_fkey(id, name)")
          .or(`company_id.is.null,company_id.neq.${id}`)
          .is("deleted_at", null)
          .order("first_name")
          .limit(500)
      : Promise.resolve({ data: [] }),
  ]);
  const contacts = ((contactRows ?? []) as Contact[]).sort((a, b) =>
    a.id === company.primary_contact_id ? -1 : b.id === company.primary_contact_id ? 1 : 0,
  );
  const linkable = (linkableRows ?? []) as unknown as Linkable[];
  const moving = move ? linkable.find((c) => c.id === move) : undefined;
  const size = (company.size as unknown as { label: string } | null)?.label;
  const owner = company.owner as unknown as { full_name: string | null; email: string } | null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={company.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <PartyBadge type={company.type} />
            {[size && `${size} people`, company.industry].filter(Boolean).join(" · ")}
          </span>
        }
        back={{ href: "/companies", label: "Companies" }}
        action={editable && <ButtonLink href={`/companies/${id}/edit`} variant="secondary"><Pencil className="size-4" aria-hidden /> Edit</ButtonLink>}
      />
      {ok && MESSAGES[ok] && <Notice>{MESSAGES[ok]}</Notice>}
      <FormMessage message={error} />

      <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
        <Card title="Details">
          <dl className="space-y-4">
            <Detail label="Sales Contact">{owner?.full_name ?? owner?.email ?? "—"}</Detail>
            <Detail label="Primary contact">
              {personName(contacts.find((c) => c.id === company.primary_contact_id)) || "Not set"}
            </Detail>
            <Detail label="Company size">{size ? `${size} people` : "Not set"}</Detail>
            <Detail label="Website">
              {company.website ? (
                <a href={company.website} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-slate-900 underline">
                  <Globe className="size-4" aria-hidden /> {company.website.replace(/^https?:\/\//, "")}
                </a>
              ) : "—"}
            </Detail>
            <Detail label="Address">
              {company.address ? (
                <span className="flex gap-2 whitespace-pre-line"><MapPin className="mt-1 size-4 shrink-0" aria-hidden />{company.address}</span>
              ) : "—"}
            </Detail>
            {company.notes && <Detail label="Notes"><span className="whitespace-pre-line">{company.notes}</span></Detail>}
          </dl>
          {user.role === "admin" && <PartyTypeForm table="companies" id={company.id} type={company.type} />}
        </Card>

        <div id="contacts" className="scroll-mt-24">
          <Card
            title={`Contacts (${contacts.length})`}
            action={editable && (
              <ButtonLink href={`/contacts/new?company=${id}`} variant="secondary">
                <UserPlus className="size-4" aria-hidden /> New contact
              </ButtonLink>
            )}
          >
            {moving && (
              <div role="alertdialog" aria-labelledby="move-title" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4">
                <p id="move-title" className="font-semibold text-amber-900">
                  {personName(moving)} is a contact of {moving.company?.name}. Move them to {company.name}?
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <form action={linkContact}>
                    <input type="hidden" name="companyId" value={id} />
                    <input type="hidden" name="contactId" value={moving.id} />
                    <input type="hidden" name="confirm" value="yes" />
                    <SubmitButton>Move to {company.name}</SubmitButton>
                  </form>
                  <ButtonLink href={`/companies/${id}#contacts`} variant="secondary">Cancel</ButtonLink>
                </div>
              </div>
            )}

            {contacts.length === 0 ? (
              <Empty>No contacts linked yet.</Empty>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {contacts.map((c) => {
                  const primary = c.id === company.primary_contact_id;
                  return (
                    <li key={c.id} className="flex flex-wrap items-center gap-3 p-4" data-testid="company-contact">
                      <div className="min-w-0 flex-1 basis-60">
                        <p className="flex flex-wrap items-center gap-2">
                          <Link href={`/contacts/${c.id}`} className="inline-flex min-h-11 items-center text-lg font-semibold text-slate-900 hover:underline">{personName(c)}</Link>
                          {primary && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-sm font-semibold text-amber-900">
                              <Star className="size-3.5 fill-current" aria-hidden /> Primary
                            </span>
                          )}
                        </p>
                        {c.job_title && <p className="text-sm text-slate-600">{c.job_title}</p>}
                        <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-slate-600">
                          {c.email && <a href={`mailto:${c.email}`} className="inline-flex min-h-11 items-center gap-1.5 hover:underline"><Mail className="size-4" aria-hidden />{c.email}</a>}
                          {c.phone && <a href={`tel:${c.phone}`} className="inline-flex min-h-11 items-center gap-1.5 hover:underline"><Phone className="size-4" aria-hidden />{c.phone}</a>}
                        </p>
                      </div>
                      {editable && (
                        <div className="flex flex-wrap gap-2">
                          <form action={setPrimaryContact}>
                            <input type="hidden" name="companyId" value={id} />
                            <input type="hidden" name="contactId" value={primary ? "" : c.id} />
                            <SubmitButton variant="secondary">{primary ? "Remove as primary" : "Make primary"}</SubmitButton>
                          </form>
                          <form action={unlinkContact}>
                            <input type="hidden" name="companyId" value={id} />
                            <input type="hidden" name="contactId" value={c.id} />
                            <SubmitButton variant="danger">Unlink</SubmitButton>
                          </form>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {editable && (
              <form action={linkContact} className="mt-5 flex flex-wrap items-end gap-2 rounded-xl bg-slate-50 p-4">
                <input type="hidden" name="companyId" value={id} />
                <div className="min-w-0 flex-1 basis-64">
                  <label htmlFor="link-contact" className="mb-1.5 block text-sm font-semibold text-slate-700">Link an existing contact</label>
                  <select id="link-contact" name="contactId" defaultValue="" className={selectClass}>
                    <option value="" disabled>Choose a contact…</option>
                    {linkable.map((c) => (
                      <option key={c.id} value={c.id}>
                        {personName(c)}
                        {c.email ? ` · ${c.email}` : ""}
                        {c.company ? ` (at ${c.company.name})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <SubmitButton>Link contact</SubmitButton>
              </form>
            )}
          </Card>
        </div>
      </div>

      <DealsCard companyId={company.id} newHref={editable ? `/deals/new?company=${company.id}` : undefined} />

      <TrackingSection
        user={user}
        companyId={company.id}
        returnTo={`/companies/${company.id}`}
        name={company.name}
        editable={editable}
        log={log}
        next={next}
      />
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-base text-slate-900">{children}</dd>
    </div>
  );
}
