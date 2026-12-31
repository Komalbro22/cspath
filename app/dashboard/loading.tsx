export default function DashboardLoading() {
  return (
    <div
      role="status"
      aria-label="Loading dashboard"
      className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-6 animate-pulse"
    >
      <div className="space-y-2">
        <div className="h-8 w-52 rounded-xl bg-surface-muted" />
        <div className="h-4 w-80 max-w-full rounded bg-surface-muted" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-32 rounded-3xl border border-border bg-surface" />
        ))}
      </div>
      <div className="h-56 rounded-3xl border border-border bg-surface" />
      <span className="sr-only">Loading dashboard...</span>
    </div>
  );
}
