"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { useEffect, useState } from "react";
import { CalendarCheck, ChevronsLeft, ChevronsRight, LogOut, Menu, MoreHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "./nav-items";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * F-061 layout:
 *  - laptop and iPad landscape (≥1024px): left sidebar, collapsible to icons;
 *  - iPad portrait (768–1023px): top bar with a menu button that opens a drawer;
 *  - phone (<768px): the same top bar, plus a bottom tab bar.
 * Every target is at least 44×44px and nothing needs hover (F-063).
 */
export function AppNav({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const items = NAV_ITEMS.filter((i) => !i.adminOnly || isAdmin);

  useEffect(() => setDrawerOpen(false), [pathname]);
  useEffect(() => setCollapsed(localStorage.getItem("nav-collapsed") === "1"), []);
  const toggleCollapsed = () => {
    setCollapsed((c) => {
      localStorage.setItem("nav-collapsed", c ? "0" : "1");
      return !c;
    });
  };

  const links = (compact: boolean) =>
    items.map(({ href, label, icon: Icon }) => (
      <Link
        key={href}
        href={href}
        aria-current={isActive(pathname, href) ? "page" : undefined}
        title={compact ? label : undefined}
        className={cn(
          "flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-slate-600 transition-colors",
          "hover:bg-slate-100 active:bg-slate-200",
          isActive(pathname, href) && "bg-slate-900 text-white hover:bg-slate-900",
          compact && "justify-center px-0",
        )}
      >
        <Icon className="size-5 shrink-0" aria-hidden />
        {!compact && <span>{label}</span>}
      </Link>
    ));

  const signOut = (compact: boolean) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        supabase().auth.signOut({ scope: "local" }); // the layout then returns to sign-in
      }}
    >
      <button
        type="submit"
        className={cn(
          "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-slate-500 hover:bg-slate-100",
          compact && "justify-center px-0",
        )}
        title={compact ? "Sign out" : undefined}
      >
        <LogOut className="size-5" aria-hidden />
        {!compact && "Sign out"}
      </button>
    </form>
  );

  const brand = (
    <span className="flex items-center gap-3">
      <span className="flex size-10 items-center justify-center rounded-xl bg-slate-900 text-amber-400">
        <CalendarCheck className="size-5" aria-hidden />
      </span>
      <span className="font-semibold text-slate-800">Pipeline CRM</span>
    </span>
  );

  return (
    <>
      {/* Sidebar: laptop and iPad landscape */}
      <aside
        aria-label="Main navigation"
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-slate-200 bg-white p-3 lg:flex",
          collapsed ? "w-[76px]" : "w-64",
        )}
      >
        <div className={cn("mb-6 flex min-h-12 items-center px-1", collapsed && "justify-center")}>
          {collapsed ? (
            <span className="flex size-10 items-center justify-center rounded-xl bg-slate-900 text-amber-400">
              <CalendarCheck className="size-5" aria-hidden />
            </span>
          ) : (
            brand
          )}
        </div>
        <nav className="flex flex-1 flex-col gap-1">{links(collapsed)}</nav>
        {signOut(collapsed)}
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="mt-1 flex min-h-11 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
        >
          {collapsed ? <ChevronsRight className="size-5" /> : <ChevronsLeft className="size-5" />}
        </button>
      </aside>

      {/* Top bar: iPad portrait and phone */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:hidden">
        {brand}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open menu"
          aria-expanded={drawerOpen}
          className="flex size-11 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100"
        >
          <Menu className="size-6" />
        </button>
      </header>

      {/* Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-slate-900/40" onClick={() => setDrawerOpen(false)} />
          <div className="absolute inset-y-0 right-0 flex w-80 max-w-[85vw] flex-col gap-1 bg-white p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              {brand}
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
                className="flex size-11 items-center justify-center rounded-xl hover:bg-slate-100"
              >
                <X className="size-6" />
              </button>
            </div>
            <nav className="flex flex-1 flex-col gap-1">{links(false)}</nav>
            {signOut(false)}
          </div>
        </div>
      )}

      {/* Bottom tab bar: phone */}
      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {items
          .filter((i) => i.tab)
          .map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={isActive(pathname, href) ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium text-slate-500",
                isActive(pathname, href) && "text-slate-900",
              )}
            >
              <Icon className="size-6" aria-hidden />
              {label}
            </Link>
          ))}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium text-slate-500"
        >
          <MoreHorizontal className="size-6" aria-hidden />
          More
        </button>
      </nav>
    </>
  );
}
