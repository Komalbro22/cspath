import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Shield } from "lucide-react";
import { Container, PageHeader } from "@/components/ui/Primitives";
import { SubjectSelector } from "@/components/SubjectSelector";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/supabase/queries";
import { getTodayInIST } from "@/lib/date";
import type { RemovalReason } from "@/lib/supabase/types";

export const metadata: Metadata = {
  title: "Onboarding",
  robots: { index: false, follow: false },
};

export default async function OnboardingPage() {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect("/login?next=/onboarding");
  }

  const supabase = await createClient();
  const todayIST = getTodayInIST();

  const [
    { data: courses },
    { data: papers },
    { data: chapters },
    { data: slots },
    { data: attempts },
    { data: myGroups },
    { data: myPapers },
    { data: mySlotChoices },
    { data: unpublishedElectives },
  ] = await Promise.all([
    supabase
      .from("courses")
      .select("*")
      .eq("published", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("papers")
      .select("*")
      .eq("published", true)
      .order("sort_order", { ascending: true }),
    supabase.from("chapters").select("paper_id").eq("published", true),
    supabase
      .from("elective_slots")
      .select("*")
      .order("group_number", { ascending: true })
      .order("paper_number", { ascending: true }),
    supabase
      .from("attempts")
      .select("*")
      .eq("published", true)
      .gte("exam_start_date", todayIST)
      .order("exam_start_date", { ascending: true }),
    supabase
      .from("student_groups")
      .select("group_number")
      .eq("user_id", ctx.user.id),
    supabase
      .from("student_papers")
      .select("paper_id, status, removed_reason")
      .eq("user_id", ctx.user.id),
    supabase
      .from("student_elective_slots")
      .select("slot_id, status, selected_paper_id, removed_reason")
      .eq("user_id", ctx.user.id),
    supabase.rpc("get_my_unpublished_elective_slots"),
  ]);

  const paperList = papers ?? [];
  const attemptList = attempts ?? [];
  const papersWithChapters = new Set((chapters ?? []).map((ch) => ch.paper_id));

  // A course is ready only when it has >=1 published paper, >=1 published chapter,
  // and >=1 upcoming published exam attempt in Asia/Kolkata.
  const readyCourseIds = (courses ?? [])
    .filter((c) => {
      const cPapers = paperList.filter((p) => p.course_id === c.id);
      const hasPaper = cPapers.length > 0;
      const hasChapter = cPapers.some((p) => papersWithChapters.has(p.id));
      const hasFutureAttempt = attemptList.some((a) => a.course_id === c.id);
      return hasPaper && hasChapter && hasFutureAttempt;
    })
    .map((c) => c.id);

  const initialCompulsoryRemovals: Record<string, RemovalReason> = {};
  for (const row of myPapers ?? []) {
    if (row.status === "removed" && row.removed_reason) {
      initialCompulsoryRemovals[row.paper_id] = row.removed_reason;
    }
  }

  const initialElectiveChoices: Record<
    string,
    { paper_id: string | null; reason: RemovalReason | null }
  > = {};
  for (const row of mySlotChoices ?? []) {
    initialElectiveChoices[row.slot_id] = {
      paper_id: row.selected_paper_id,
      reason: row.removed_reason,
    };
  }

  return (
    <>
      <PageHeader
        eyebrow="Setup your plan"
        title="Choose your subjects."
        description="Follow the five short steps to select your level, groups, papers, electives, and upcoming exam attempt."
      />

      <Container className="py-10 md:py-14">
        <div className="mx-auto max-w-3xl space-y-6">
          {ctx.profile.role === "admin" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-primary-soft/50 px-4 py-3 text-sm text-ink">
              <span>You are signed in as an admin.</span>
              <Link
                href="/admin"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-white hover:bg-primary-hover"
              >
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                Admin panel
              </Link>
            </div>
          )}
          <SubjectSelector
            mode="onboarding"
            courses={courses ?? []}
            readyCourseIds={readyCourseIds}
            papers={paperList}
            slots={slots ?? []}
            attempts={attemptList}
            initialFullName={ctx.profile.full_name}
            initialCourseId={ctx.profile.course_id}
            initialGroups={(myGroups ?? []).map((g) => g.group_number)}
            initialAttemptId={ctx.profile.attempt_id}
            initialDailyHours={
              ctx.profile.daily_hours ? Number(ctx.profile.daily_hours) : null
            }
            initialCompulsoryRemovals={initialCompulsoryRemovals}
            initialElectiveChoices={initialElectiveChoices}
            unpublishedElectives={unpublishedElectives ?? []}
          />
        </div>
      </Container>
    </>
  );
}
