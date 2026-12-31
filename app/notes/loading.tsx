export default function NotesLoading() {
  return (
    <div
      role="status"
      aria-label="Loading study notes"
      className="mx-auto max-w-6xl px-4 py-12 sm:px-6 space-y-6 animate-pulse"
    >
      <div className="space-y-3 max-w-2xl">
        <div className="h-5 w-24 rounded-full bg-surface-muted" />
        <div className="h-9 w-64 rounded-xl bg-surface-muted" />
        <div className="h-4 w-96 max-w-full rounded bg-surface-muted" />
      </div>
      <div className="h-44 rounded-3xl border border-border bg-surface" />
      <span className="sr-only">Loading study notes...</span>
    </div>
  );
}
