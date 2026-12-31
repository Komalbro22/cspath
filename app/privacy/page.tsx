import type { Metadata } from "next";
import Link from "next/link";
import { Container, PageHeader } from "@/components/ui/Primitives";
import { siteConfig } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How CS Path collects, stores, protects, and deletes account and study data.",
  alternates: { canonical: `${siteConfig.url}/privacy` },
  openGraph: {
    title: "Privacy Policy · CS Path",
    description:
      "How CS Path collects, stores, protects, and deletes account and study data.",
    url: `${siteConfig.url}/privacy`,
  },
};

export default function PrivacyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Policies"
        title="Privacy Policy"
        description={`Last updated: ${siteConfig.lastPolicyUpdate}. This policy explains what data CS Path collects, how it is protected, and how you can delete it.`}
      />

      <Container className="py-12 md:py-16">
        <div className="max-w-3xl space-y-8">
          <article className="space-y-8 text-ink-muted leading-relaxed">
            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                1. Data we collect and store
              </h2>
              <p>
                Authentication, database, and private file storage are powered
                by Supabase. CS Path stores only what is needed to run the study
                hub and your account:
              </p>
              <ul className="list-disc space-y-1.5 pl-6 text-sm sm:text-base">
                <li>
                  <strong className="text-ink">Account details:</strong> email
                  address, sign-in method (Google, email and password, or magic
                  link), join date, last active timestamp, and password hash
                  managed securely by Supabase Auth.
                </li>
                <li>
                  <strong className="text-ink">Profile &amp; study plan:</strong>{" "}
                  display name, role (<code>student</code> or <code>admin</code>
                  ), suspension status (and reason, if suspended), chosen course,
                  target exam attempt, daily study hours, selected groups,
                  active/removed papers (with removal reasons), and elective
                  choices.
                </li>
                <li>
                  <strong className="text-ink">
                    Community submissions &amp; PDFs:
                  </strong>{" "}
                  when you submit a resource on <code>/contribute</code>, we
                  store the title, chapter, source/ownership declaration,
                  external URL or uploaded PDF (max 10 MB), file size, and
                  review status. Uploaded PDFs remain in a private storage
                  bucket and are served via short-lived signed download links.
                  Approved items show your display name publicly — never your
                  email address.
                </li>
                <li>
                  <strong className="text-ink">Reports:</strong> when you report
                  a note, lecture, or PDF, we store the category, details,
                  timestamp (used for the daily limit of 3 copyright reports per
                  user per IST day), and moderation outcome.
                </li>
                <li>
                  <strong className="text-ink">Browser storage:</strong> your
                  light/dark theme preference in{" "}
                  <code className="text-ink">localStorage</code>, plus essential
                  authentication session cookies.
                </li>
              </ul>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                2. How we use your data
              </h2>
              <ul className="list-disc space-y-1.5 pl-6 text-sm sm:text-base">
                <li>
                  Authenticate your account and protect access to personal
                  routes such as <code>/dashboard</code>,{" "}
                  <code>/settings/subjects</code>, and <code>/contribute</code>.
                </li>
                <li>
                  Calculate your exam days remaining and daily study target in
                  India Standard Time (<code>Asia/Kolkata</code>).
                </li>
                <li>
                  Review community submissions, enforce upload and reporting
                  limits, and handle copyright complaints.
                </li>
                <li>
                  Maintain security and moderation accountability through audit
                  logs.
                </li>
              </ul>
              <p className="text-sm sm:text-base">
                CS Path does <strong className="text-ink">not</strong> sell
                personal data, run third-party advertising trackers, or store
                quiz scores, mistake notebooks, or video watch histories.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                3. What site admins can see
              </h2>
              <p>
                Admin access is enforced directly inside the database via
                row-level security (RLS) policies and server-side checks.
                Authorized CS Path admins can view student emails, display
                names, selected course/attempt/subjects, join date, last active
                time, suspension status, submitted notes (including pending
                files), and reports.
              </p>
              <p>
                Emails are <strong className="text-ink">never</strong> shown to
                other students or on public pages. Admins can{" "}
                <strong className="text-ink">never</strong> view passwords,
                password hashes, or change user roles from the admin panel.
                Analytics CSV exports contain aggregate counts only, with no
                emails or personal identifiers.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                4. External links &amp; YouTube embeds
              </h2>
              <p>
                Chapter pages may link to official ICSI PDFs or permitted
                external study resources and may embed YouTube videos. Opening
                those links or playing embedded videos is governed by the
                respective third party&apos;s privacy policy (such as ICSI or
                Google/YouTube).
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                5. Students under 18
              </h2>
              <p>
                Some CSEET students may be under 18 years of age. If you are
                under 18, please use CS Path accounts and submit content only
                with the knowledge and consent of a parent or guardian. Parents
                or guardians may request account or data removal anytime by
                emailing{" "}
                <a
                  href={`mailto:${siteConfig.contactEmail}`}
                  className="text-primary-text font-medium underline"
                >
                  {siteConfig.contactEmail}
                </a>
                .
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                6. Account deletion &amp; data retention
              </h2>
              <p>
                Student accounts can be permanently deleted anytime under{" "}
                <Link
                  href="/settings/subjects"
                  className="text-primary-text underline"
                >
                  Manage subjects → Delete account
                </Link>
                . Deletion removes your authentication account, profile, saved
                subjects, and uploaded files from private storage. Moderation
                audit logs (recording who approved, rejected, blocked, or
                deleted an item, and when) are retained for security and
                accountability without keeping your login account.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                7. Changes &amp; contact
              </h2>
              <p>
                We may update this Privacy Policy as new features are added; the
                date at the top reflects the latest revision. For privacy
                questions, correction requests, or data removal requests, email{" "}
                <a
                  href={`mailto:${siteConfig.contactEmail}`}
                  className="text-primary-text font-medium underline"
                >
                  {siteConfig.contactEmail}
                </a>
                .
              </p>
            </section>
          </article>

          <div className="border-t border-border pt-6 text-sm text-ink-muted">
            See also:{" "}
            <Link href="/terms" className="text-primary-text underline">
              Terms of Use
            </Link>{" "}
            and{" "}
            <Link href="/copyright" className="text-primary-text underline">
              Copyright &amp; Takedown
            </Link>
            .
          </div>
        </div>
      </Container>
    </>
  );
}
