export default function AdminLoading() {
  return (
    <div
      role="status"
      aria-label="Loading admin panel"
      className="space-y-6 animate-pulse"
    >
      <div className="space-y-2">
        <div className="h-4 w-32 rounded bg-surface-muted" />
        <div className="h-9 w-56 rounded-xl bg-surface-muted" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-3xl border border-border bg-surface" />
        ))}
      </div>
      <div className="h-64 rounded-3xl border border-border bg-surface" />
      <span className="sr-only">Loading admin panel...</span>
    </div>
  );
}
