import { NextResponse, type NextRequest } from "next/server";
import { authenticateApiRequest } from "@/lib/api/auth";

/**
 * Read-only aggregate analytics summary (zero PII / emails returned).
 * Requires `analytics:read` (or `admin:*`) scoped Bearer API key.
 */
export async function GET(request: NextRequest) {
  const auth = await authenticateApiRequest(request, "analytics:read");
  if (!auth.ok) return auth.response;

  const admin = auth.admin;
  const now = Date.now();
  const d7 = new Date(now - 7 * 86_400_000).toISOString();
  const d30 = new Date(now - 30 * 86_400_000).toISOString();

  const [
    coursesRes,
    papersRes,
    chaptersRes,
    notesRes,
    studyNotesRes,
    questionsRes,
    quizRes,
    lecturesRes,
    totalUsersRes,
    onboardedRes,
    active7Res,
    active30Res,
    pendingSubsRes,
    openReportsRes,
    quizAttemptsRes,
  ] = await Promise.all([
    admin.from("courses").select("id", { count: "exact", head: true }).eq("published", true),
    admin.from("papers").select("id", { count: "exact", head: true }).eq("published", true),
    admin.from("chapters").select("id", { count: "exact", head: true }).eq("published", true),
    admin.from("notes").select("id", { count: "exact", head: true }).eq("published", true),
    admin.from("study_notes").select("id", { count: "exact", head: true }).eq("published", true),
    admin.from("chapter_questions").select("id", { count: "exact", head: true }).eq("published", true),
    admin.from("quiz_questions").select("id", { count: "exact", head: true }).eq("published", true),
    admin.from("lectures").select("id", { count: "exact", head: true }).eq("published", true),
    admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student"),
    admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student").eq("onboarding_completed", true),
    admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student").gte("last_active_at", d7),
    admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student").gte("last_active_at", d30),
    admin.from("submissions").select("id", { count: "exact", head: true }).eq("status", "pending"),
    admin.from("reports").select("id", { count: "exact", head: true }).eq("status", "open"),
    admin.from("quiz_attempts").select("id", { count: "exact", head: true }),
  ]);

  return NextResponse.json({
    generated_at: new Date().toISOString(),
    content: {
      published_courses: coursesRes.count ?? 0,
      published_papers: papersRes.count ?? 0,
      published_chapters: chaptersRes.count ?? 0,
      published_notes: notesRes.count ?? 0,
      published_study_notes: studyNotesRes.count ?? 0,
      published_questions: questionsRes.count ?? 0,
      published_quiz_questions: quizRes.error ? 0 : (quizRes.count ?? 0),
      published_lectures: lecturesRes.count ?? 0,
    },
    students: {
      total: totalUsersRes.count ?? 0,
      onboarded: onboardedRes.count ?? 0,
      active_7d: active7Res.count ?? 0,
      active_30d: active30Res.count ?? 0,
    },
    moderation: {
      pending_submissions: pendingSubsRes.count ?? 0,
      open_reports: openReportsRes.count ?? 0,
    },
    engagement: {
      total_quiz_attempts: quizAttemptsRes.error ? 0 : (quizAttemptsRes.count ?? 0),
    },
  });
}
