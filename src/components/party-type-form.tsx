import { SubmitButton } from "./ui-kit";
import { setPartyType } from "@/app/(app)/contacts/actions";

/** F-015: admins can correct Prospect / Customer by hand. */
export function PartyTypeForm({ table, id, type }: { table: "contacts" | "companies"; id: string; type: string }) {
  const to = type === "customer" ? "prospect" : "customer";
  return (
    <form action={setPartyType} className="mt-4 border-t border-slate-100 pt-4">
      <input type="hidden" name="table" value={table} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="type" value={to} />
      <p className="mb-2 text-sm text-slate-500">
        Admins only. This normally changes automatically when a deal is won.
      </p>
      <SubmitButton variant="secondary">Mark as {to === "customer" ? "Customer" : "Prospect"}</SubmitButton>
    </form>
  );
}
