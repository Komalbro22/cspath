export default function CoursesLoading() {
  return (
    <div
      role="status"
      aria-label="Loading courses"
      className="animate-pulse"
    >
      <div className="border-b border-border bg-surface-muted/45">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 space-y-3">
          <div className="h-4 w-24 rounded-full bg-surface" />
          <div className="h-10 w-2/3 rounded-2xl bg-surface" />
          <div className="h-4 w-1/2 rounded-lg bg-surface" />
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-32 rounded-3xl border border-border bg-surface" />
        ))}
      </div>
      <span className="sr-only">Loading courses...</span>
    </div>
  );
}
