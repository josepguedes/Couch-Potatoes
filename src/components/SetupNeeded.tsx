/** Shown when required env vars are missing. English only: i18n isn't loaded yet. */
export function SetupNeeded({ missing }: { missing: string[] }) {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="border-border bg-surface w-full max-w-lg rounded-2xl border p-6 sm:p-8">
        <h1 className="text-2xl font-bold">Couch Potatoes needs setting up</h1>
        <p className="text-muted mt-2">These environment variables are missing:</p>
        <ul className="mt-3 flex flex-col gap-1">
          {missing.map((name) => (
            <li key={name}>
              <code className="bg-bg text-accent rounded px-2 py-1 text-sm">{name}</code>
            </li>
          ))}
        </ul>
        <ol className="text-muted mt-5 list-decimal space-y-2 pl-5 text-sm">
          <li>
            Copy <code className="text-text">.env.example</code> to{' '}
            <code className="text-text">.env.local</code> in the project folder.
          </li>
          <li>
            Fill in your Supabase project URL and anon key (Supabase dashboard → Project Settings →
            API).
          </li>
          <li>Restart the dev server. Vite only reads env files when it starts.</li>
        </ol>
        <p className="text-muted mt-5 text-xs">
          On Vercel, add them under Settings → Environment Variables and redeploy.
        </p>
      </div>
    </main>
  );
}
