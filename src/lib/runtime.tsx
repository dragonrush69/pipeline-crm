"use client";

import { Suspense, use, useDeferredValue, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

// Lets screens written as "load data, then build the page" run in the browser (D-029).
// A screen's builder is an async function returning JSX. It runs again when the address changes
// or after anything is saved (invalidate), keeping the old screen visible while it loads.

class RedirectSignal extends Error {
  constructor(public url: string) {
    super(`redirect:${url}`);
  }
}
class NotFoundSignal extends Error {}

/** Fixes addresses built as `${record}?ok=…` when the record address already has `?id=`. */
export function tidyUrl(url: string): string {
  const [base, ...hash] = url.split("#");
  const i = base.indexOf("?");
  const fixed = i < 0 ? base : base.slice(0, i + 1) + base.slice(i + 1).replaceAll("?", "&");
  return hash.length ? `${fixed}#${hash.join("#")}` : fixed;
}

/** Stops what's running and moves to another page. */
export function redirect(url: string): never {
  throw new RedirectSignal(tidyUrl(url));
}
export function notFound(): never {
  throw new NotFoundSignal();
}

// --- Saved data changed: every screen reloads -------------------------------
let version = 0;
const listeners = new Set<() => void>();
export function invalidate() {
  version++; // screens load afresh; the old version stays cached so it can show until the new one is ready
  listeners.forEach((l) => l());
}

/** Forgets every loaded screen (on sign-in and sign-out, so nobody sees the previous person's data). */
export function resetScreens() {
  cache.clear();
  invalidate();
}
/** Kept so the save functions read as before; any saved change reloads every screen. */
export function revalidatePath(path?: string) {
  void path;
  invalidate();
}
const useVersion = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
    () => 0,
  );

// --- Moving between pages from save functions -------------------------------
let navigate: (url: string) => void = (url) => {
  window.location.assign(url);
};
export function NavigationBridge() {
  const router = useRouter();
  useEffect(() => {
    navigate = (url) => router.push(url);
  }, [router]);
  return null;
}

/** Wraps a save function: a redirect inside it reloads the data and moves to the new page. */
export function action<A extends unknown[], R>(fn: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof RedirectSignal) {
        invalidate();
        navigate(e.url);
        return (args[0] ?? undefined) as R; // a form's previous state; it's replaced by the new page
      }
      throw e;
    }
  };
}

/** `/contacts/view?id=1` + `ok=saved` → `/contacts/view?id=1&ok=saved` (keeps any #anchor last). */
export function withParams(path: string, params: string): string {
  const [base, hash] = path.split("#");
  return `${base}${base.includes("?") ? "&" : "?"}${params}${hash ? `#${hash}` : ""}`;
}

// --- Screens ---------------------------------------------------------------------
type Outcome = { node: ReactNode } | { redirect: string } | { notFound: true } | { error: string };
const cache = new Map<string, Promise<Outcome>>();

export type PageProps = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> };
type Builder = (props: PageProps) => Promise<ReactNode>;

function run(key: string, build: Builder, query: string): Promise<Outcome> {
  let p = cache.get(key);
  if (!p) {
    const sp = Object.fromEntries(new URLSearchParams(query));
    p = build({ params: Promise.resolve({ id: sp.id ?? "" }), searchParams: Promise.resolve(sp) }).then(
      (node) => ({ node }),
      (e: unknown) =>
        e instanceof RedirectSignal ? { redirect: e.url } : e instanceof NotFoundSignal ? { notFound: true } : { error: e instanceof Error ? e.message : String(e) },
    );
    cache.set(key, p);
    for (const old of cache.keys()) if (cache.size > 40) cache.delete(old); // keep the most recent screens only
  }
  return p;
}

function Screen({ promise }: { promise: Promise<Outcome> }) {
  const outcome = use(promise);
  const router = useRouter();
  const target = "redirect" in outcome ? outcome.redirect : null;
  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);
  useEffect(() => {
    // Anchors like #next-step only exist once the data has loaded.
    if ("node" in outcome && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [outcome]);
  if ("node" in outcome) return <>{outcome.node}</>;
  if ("notFound" in outcome) return <Message title="Not found" text="This record doesn't exist, or you don't have access to it." />;
  if ("error" in outcome) return <Message title="Something went wrong" text="Please reload the page. If it keeps happening, tell your administrator." />;
  return <Loading />;
}

function Runner({ build, title }: { build: Builder; title: string }) {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const v = useVersion();
  const key = useDeferredValue(`${v}|${pathname}?${query}`);
  const [, path] = key.split("|");
  useEffect(() => {
    document.title = `${title} · Pipeline CRM`;
  }, [title]);
  return <Screen promise={run(key, build, path.split("?")[1] ?? "")} />;
}

/** Turns a "load then build" screen into a browser page. */
export function clientPage(build: Builder, title: string) {
  return function Page() {
    return (
      <Suspense fallback={<Loading />}>
        <Runner build={build} title={title} />
      </Suspense>
    );
  };
}

export function Loading() {
  return (
    <p role="status" data-testid="loading" className="flex items-center justify-center gap-2 p-10 text-slate-700">
      <Loader2 className="size-5 animate-spin" aria-hidden /> Loading…
    </p>
  );
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-8">
      <h1 className="text-3xl font-bold text-slate-900">{title}</h1>
      <p className="mt-2 text-lg text-slate-500">{text}</p>
    </div>
  );
}
