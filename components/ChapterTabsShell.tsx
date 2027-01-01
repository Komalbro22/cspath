import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Container } from "@/components/ui/Primitives";
import type { ResolvedChapterContext } from "@/lib/supabase/chapterQueries";

export function ChapterTabsShell({
  ctx,
  activeTab,
  pageTitle,
  children,
}: {
  ctx: ResolvedChapterContext;
  activeTab: "overview" | "notes" | "questions" | "formats" | "quiz";
  pageTitle?: string;
  children: React.ReactNode;
}) {
  const { course, paper, chapter, tabs, basePath, isDraftPreview } = ctx;
  const hasGroups = course.has_groups !== false;

  const tabItems: {
    key: "overview" | "notes" | "questions" | "formats" | "quiz";
    label: string;
    href: string;
    badge?: string;
    visible: boolean;
  }[] = [
    { key: "overview", label: "Overview", href: basePath, visible: true },
    {
      key: "notes",
      label: "Notes",
      href: `${basePath}/notes`,
      badge: tabs.noteIsDraft ? "Draft" : undefined,
      visible: tabs.hasNote,
    },
    {
      key: "questions",
      label: `Questions${tabs.questionsCount > 0 ? ` (${tabs.questionsCount})` : ""}`,
      href: `${basePath}/questions`,
      badge: tabs.hasDraftQuestions && !tabs.questionsCount ? "Draft" : undefined,
      visible: tabs.questionsCount > 0,
    },
    {
      key: "formats",
      label: `Formats${tabs.formatsCount > 0 ? ` (${tabs.formatsCount})` : ""}`,
      href: `${basePath}/formats`,
      badge: tabs.hasDraftFormats && !tabs.formatsCount ? "Draft" : undefined,
      visible: tabs.formatsCount > 0,
    },
    {
      key: "quiz",
      label: `Quiz${tabs.quizCount > 0 ? ` (${tabs.quizCount})` : ""}`,
      href: `${basePath}/quiz`,
      badge: tabs.hasDraftQuiz && !tabs.quizCount ? "Draft" : undefined,
      visible: tabs.quizCount > 0,
    },
  ];

  const visibleTabs = tabItems.filter((t) => t.visible);

  return (
    <>
      <section className="no-print border-b border-border bg-surface-muted/45">
        <Container className="py-8 md:py-10 space-y-4">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink-muted"
          >
            <Link href="/courses" className="hover:text-primary-text hover:underline">
              Courses
            </Link>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <Link
              href={`/courses/${course.slug}`}
              className="hover:text-primary-text hover:underline"
            >
              {course.short_name}
            </Link>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <Link
              href={`/courses/${course.slug}/${paper.slug}`}
              className="hover:text-primary-text hover:underline"
            >
              Paper {paper.code}
            </Link>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {activeTab === "overview" ? (
              <span className="text-ink font-semibold">{chapter.title}</span>
            ) : (
              <>
                <Link href={basePath} className="hover:text-primary-text hover:underline">
                  {chapter.title}
                </Link>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="text-ink font-semibold capitalize">{activeTab}</span>
              </>
            )}
          </nav>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-text">
              {hasGroups
                ? `${course.short_name} · ${paper.group_name} · Paper ${paper.code}`
                : `${course.short_name} · Paper ${paper.code}`}
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              {pageTitle ?? chapter.title}
            </h1>
            <p className="text-sm text-ink-muted tabular-nums">
              Est. ~{Number(chapter.effort_hours)} hrs (rough)
              {chapter.weightage > 0 ? ` · ${chapter.weightage}% exam weightage` : ""}
            </p>
          </div>

          {isDraftPreview && (
            <div
              role="alert"
              className="rounded-xl border border-border bg-accent-soft px-4 py-2.5 text-xs font-semibold text-ink"
            >
              Admin draft preview — not cached and excluded from search indexing.
            </div>
          )}

          {visibleTabs.length > 1 && (
            <div className="space-y-1.5 pt-2">
              <nav
                aria-label="Chapter sections"
                className="flex flex-wrap items-center gap-1.5"
              >
                {visibleTabs.map((t) => {
                  const active = t.key === activeTab;
                  return (
                    <Link
                      key={t.key}
                      href={t.href}
                      aria-current={active ? "page" : undefined}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                        active
                          ? "bg-primary text-white"
                          : "border border-border bg-surface text-ink-muted hover:text-ink hover:bg-surface-muted"
                      }`}
                    >
                      <span>{t.label}</span>
                      {t.badge && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            active
                              ? "bg-white/20 text-white"
                              : "bg-accent-soft text-accent-text"
                          }`}
                        >
                          {t.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>
              <p className="text-[11px] text-ink-muted">
                Tabs show only sections published for this chapter.
              </p>
            </div>
          )}
        </Container>
      </section>

      <Container className="print-only-content py-8 md:py-12">
        {children}
      </Container>
    </>
  );
}
