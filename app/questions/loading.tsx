export default function QuestionsLoading() {
  return (
    <div
      role="status"
      aria-label="Loading practice questions"
      className="mx-auto max-w-6xl px-4 py-12 sm:px-6 space-y-6 animate-pulse"
    >
      <div className="space-y-3 max-w-2xl">
        <div className="h-5 w-32 rounded-full bg-surface-muted" />
        <div className="h-9 w-72 rounded-xl bg-surface-muted" />
        <div className="h-4 w-96 max-w-full rounded bg-surface-muted" />
      </div>
      <div className="h-44 rounded-3xl border border-border bg-surface" />
      <span className="sr-only">Loading practice questions...</span>
    </div>
  );
}
