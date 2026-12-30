import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Container, PageHeader } from "@/components/ui/Primitives";
import { SubjectSelector } from "@/components/SubjectSelector";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/supabase/queries";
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

  const [
    { data: courses },
    { data: papers },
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
    supabase
      .from("elective_slots")
      .select("*")
      .order("group_number", { ascending: true })
      .order("paper_number", { ascending: true }),
    supabase
      .from("attempts")
      .select("*")
      .eq("published", true)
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
        description="Follow the five short steps to select your level, groups, papers, electives, and exam attempt."
      />

      <Container className="py-10 md:py-14">
        <div className="mx-auto max-w-3xl">
          <SubjectSelector
            mode="onboarding"
            courses={courses ?? []}
            papers={papers ?? []}
            slots={slots ?? []}
            attempts={attempts ?? []}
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
