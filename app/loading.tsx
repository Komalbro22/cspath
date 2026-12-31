export default function RootLoading() {
  return (
    <div
      role="status"
      aria-label="Loading page"
      className="mx-auto max-w-6xl px-4 py-12 sm:px-6 space-y-8 animate-pulse"
    >
      <div className="space-y-3 max-w-2xl">
        <div className="h-5 w-28 rounded-full bg-surface-muted" />
        <div className="h-10 w-3/4 rounded-2xl bg-surface-muted" />
        <div className="h-4 w-full rounded-lg bg-surface-muted" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-44 rounded-3xl border border-border bg-surface" />
        ))}
      </div>
      <span className="sr-only">Loading content...</span>
    </div>
  );
}
