import { CalendarCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signInForTesting, signInWithGoogle } from "./actions";
import { TimeZoneSync } from "@/components/time-zone-sync";

const MESSAGES: Record<string, string> = {
  access: "Access not granted. Ask your administrator for an invitation.",
  inactive: "Your account has been deactivated. Contact your administrator.",
  google: "Google sign-in didn't work. Please try again.",
  credentials: "Those test credentials didn't work.",
};

export const metadata = { title: "Sign in · Pipeline CRM" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const message = error ? (MESSAGES[error] ?? MESSAGES.google) : null;
  const testLogin = process.env.ENABLE_TEST_LOGIN === "true";

  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-100 p-4">
      <TimeZoneSync />
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-8 flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-slate-900 text-amber-400">
            <CalendarCheck className="size-6" aria-hidden />
          </span>
          <span className="text-lg font-medium text-slate-600">Pipeline CRM</span>
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-slate-900">Welcome</h1>
        <p className="mt-2 text-lg text-slate-500">Sign in to see today at a glance.</p>

        {message && (
          <p role="alert" className="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {message}
          </p>
        )}

        <form action={signInWithGoogle} className="mt-8">
          <Button type="submit" size="lg" className="h-14 w-full rounded-2xl bg-slate-900 text-base hover:bg-slate-800">
            <GoogleMark /> Sign in with Google
          </Button>
        </form>

        {testLogin && (
          <form action={signInForTesting} className="mt-8 space-y-3 border-t border-dashed border-slate-200 pt-6" data-testid="test-login">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">Local testing only</p>
            <div className="space-y-1">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" inputMode="email" autoComplete="username" className="h-11" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" autoComplete="current-password" className="h-11" />
            </div>
            <Button type="submit" variant="outline" className="h-11 w-full rounded-xl">
              Sign in as test user
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  );
}
