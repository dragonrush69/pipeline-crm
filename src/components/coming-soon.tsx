export function ComingSoon({ title, features }: { title: string; features: string }) {
  return (
    <div className="space-y-6">
      <header className="rounded-3xl border border-slate-200 bg-white px-6 py-6 md:px-8">
        <h1 className="text-4xl font-bold tracking-tight text-slate-900">{title}</h1>
        <p className="mt-1 text-lg text-slate-500">Coming next · {features}</p>
      </header>
    </div>
  );
}
