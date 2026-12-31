"use client";

import { useState, useTransition } from "react";
import { Layers, Loader2 } from "lucide-react";
import { toggleCourseHasGroupsAction } from "@/lib/supabase/adminActions";

export function CourseGroupsSwitch({
  courseId,
  courseName,
  hasGroups,
}: {
  courseId: string;
  courseName: string;
  hasGroups: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleToggle = () => {
    setError(null);
    startTransition(async () => {
      const res = await toggleCourseHasGroupsAction(courseId, !hasGroups);
      if (res?.error) setError(res.error);
    });
  };

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={hasGroups}
        aria-label={`Use groups for ${courseName}`}
        disabled={isPending}
        onClick={handleToggle}
        className={`inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
          hasGroups
            ? "border-primary/40 bg-primary-soft text-primary-text"
            : "border-border-strong bg-surface-muted text-ink"
        }`}
      >
        {isPending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>{hasGroups ? "Groups: On" : "Groups: Off (subjects only)"}</span>
      </button>
      {error && (
        <span role="alert" className="text-[11px] font-medium text-danger max-w-[220px]">
          {error}
        </span>
      )}
    </div>
  );
}
