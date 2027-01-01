import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Container, PageHeader } from "@/components/ui/Primitives";
import {
  ContributeClient,
  type ChapterOption,
  type MySubmissionItem,
} from "@/components/ContributeClient";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/supabase/queries";

export const metadata: Metadata = {
  title: "Share Your Notes",
  robots: { index: false, follow: false },
};

export default async function ContributePage({
  searchParams,
}: {
  searchParams: Promise<{ chapter?: string }>;
}) {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect("/login?next=/contribute");
  }

  const params = await searchParams;
  const supabase = await createClient();

  const [coursesRes, papersRes, chaptersRes, subsRes] = await Promise.all([
    supabase
      .from("courses")
      .select("id, short_name")
      .eq("published", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("papers")
      .select("id, course_id, code, title")
      .eq("published", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("chapters")
      .select("id, paper_id, title")
      .eq("published", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("submissions")
      .select("*")
      .eq("user_id", ctx.user.id)
      .order("created_at", { ascending: false }),
  ]);

  const courseById = new Map(
    (coursesRes.data ?? []).map((c) => [c.id, c.short_name])
  );
  const paperById = new Map(
    (papersRes.data ?? []).map((p) => [p.id, p])
  );

  const chapterOptions: ChapterOption[] = [];
  const chapterMeta = new Map<
    string,
    { title: string; paper_code: string; course_name: string }
  >();

  for (const ch of chaptersRes.data ?? []) {
    const paper = paperById.get(ch.paper_id);
    if (!paper) continue;
    const courseName = courseById.get(paper.course_id);
    if (!courseName) continue;

    chapterOptions.push({
      id: ch.id,
      title: ch.title,
      paper_id: paper.id,
      paper_code: paper.code,
      paper_title: paper.title,
      course_id: paper.course_id,
      course_name: courseName,
    });
    chapterMeta.set(ch.id, {
      title: ch.title,
      paper_code: paper.code,
      course_name: courseName,
    });
  }

  const migrationPending = Boolean(subsRes.error);
  const rawSubs = subsRes.error ? [] : (subsRes.data ?? []);
  const pendingCount = rawSubs.filter(
    (s) => s.status === "pending" && s.kind !== "lecture"
  ).length;

  const mySubmissions: MySubmissionItem[] = rawSubs.map((s) => {
    const meta = chapterMeta.get(s.chapter_id);
    return {
      id: s.id,
      kind: s.kind,
      title: s.title,
      chapter_title: meta?.title ?? "Chapter",
      paper_code: meta?.paper_code ?? "—",
      course_name: meta?.course_name ?? "Course",
      source_url: s.source_url,
      original_filename: s.original_filename,
      file_size_bytes: s.file_size_bytes,
      status: s.status,
      rejection_reason: s.rejection_reason,
      created_at: s.created_at,
    };
  });

  return (
    <>
      <PageHeader
        eyebrow="Community notes"
        title="Share your notes."
        description="Upload a PDF (up to 10 MB) or share a helpful link. Every submission will be reviewed before appearing under your display name."
      />

      <Container className="py-10 md:py-14 space-y-6">
        <div className="max-w-3xl mx-auto space-y-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-text hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to dashboard
          </Link>

          {migrationPending ? (
            <div
              role="alert"
              className="rounded-2xl border border-border bg-accent-soft p-4 text-sm text-ink"
            >
              Community submissions are almost ready. Run{" "}
              <code className="break-all">
                supabase/migrations/20261231000300_admin_part2_submissions_reports.sql
              </code>{" "}
              in the CS Path Supabase SQL Editor to enable uploads and review.
            </div>
          ) : (
            <ContributeClient
              userId={ctx.user.id}
              isBlocked={Boolean(ctx.profile.is_blocked)}
              chapters={chapterOptions}
              initialChapterId={params.chapter}
              submissions={mySubmissions}
              pendingCount={pendingCount}
            />
          )}
        </div>
      </Container>
    </>
  );
}
