"use client";

import { clientPage, redirect } from "@/lib/runtime";

/** "Customers" became "Contacts" (D-022); old bookmarks still work. */
async function Customers(): Promise<never> {
  redirect("/contacts");
}

export default clientPage(Customers, "Contacts");
