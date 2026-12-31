export default function ChapterLoading() {
  return (
    <div
      role="status"
      aria-label="Loading chapter"
      className="animate-pulse"
    >
      <div className="border-b border-border bg-surface-muted/45">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-4">
          <div className="h-3.5 w-64 rounded bg-surface" />
          <div className="h-9 w-2/3 rounded-xl bg-surface" />
          <div className="h-4 w-36 rounded bg-surface" />
          <div className="flex gap-2 pt-2">
            <div className="h-9 w-24 rounded-xl bg-surface" />
            <div className="h-9 w-20 rounded-xl bg-surface" />
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
        <div className="aspect-video w-full rounded-3xl border border-border bg-surface-muted" />
        <div className="h-24 rounded-2xl border border-border bg-surface" />
        <div className="h-24 rounded-2xl border border-border bg-surface" />
      </div>
      <span className="sr-only">Loading chapter...</span>
    </div>
  );
}
