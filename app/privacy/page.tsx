import type { Metadata } from "next";
import Link from "next/link";
import { Container, DraftBanner, PageHeader } from "@/components/ui/Primitives";
import { siteConfig } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Privacy Policy (Draft)",
  description:
    "Draft privacy policy for CS Path, marked for legal review.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Draft · Pending review"
        title="Privacy Policy"
        description={`Last updated: ${siteConfig.lastPolicyUpdate}. Draft policy — pending legal review.`}
      />

      <Container className="py-12 md:py-16">
        <div className="max-w-3xl space-y-8">
          <DraftBanner title="Draft, pending review">
            This policy reflects the data CS Path stores today and must be
            reviewed against applicable Indian law (including the Digital
            Personal Data Protection Act, 2023) before wide public promotion.
          </DraftBanner>

          <article className="space-y-8 text-ink-muted leading-relaxed">
            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                1. Data we currently store
              </h2>
              <p>
                Authentication and database storage are powered by Supabase.
                Today we store:
              </p>
              <ul className="list-disc space-y-1.5 pl-6 text-sm sm:text-base">
                <li>
                  <strong className="text-ink">Account info:</strong> email
                  address, sign-in provider (Google, email password, or magic
                  link), join date, last active timestamp, and password hash
                  managed by Supabase Auth.
                </li>
                <li>
                  <strong className="text-ink">Profile &amp; study plan:</strong>{" "}
                  display name, role (<code>student</code> or <code>admin</code>
                  ), suspension status (and reason, if suspended), selected
                  course, target exam attempt, daily study hours, selected
                  groups, active/removed papers (and removal reasons), and
                  elective slot choices.
                </li>
                <li>
                  <strong className="text-ink">Community submissions &amp; reports:</strong>{" "}
                  if you submit notes from <code>/contribute</code>, we store the
                  title, selected chapter, source declaration, external URL or
                  uploaded PDF (max 10 MB, kept in a private storage bucket until
                  approved), and review status. Approved items show your display
                  name publicly, never your email. If you report an item, we store
                  the reason, details, and review outcome.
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
                2. What site admins can see
              </h2>
              <p>
                Access to admin tools is enforced directly in the database.
                Authorized CS Path admins can view student emails, display
                names, selected course/attempt/subjects, join date, last active
                time, account status (active or suspended), and any notes or
                reports you submit once those features are enabled. Emails are{" "}
                <strong className="text-ink">never</strong> shown to other
                students or on public pages.
              </p>
              <p>
                Admins can <strong className="text-ink">never</strong> view
                passwords, password hashes, or edit account roles through the
                admin panel. Analytics exports contain aggregate counts only,
                without emails or personal identifiers.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                3. What we do not store yet
              </h2>
              <p>
                We do not currently run advertising trackers, sell user data, or
                collect video watch logs, quiz scores, or mistake notebooks.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                4. Students under 18 (DPDP review item)
              </h2>
              <p>
                {/* TODO: Define verifiable parental consent process before wide public launch. */}
                Because some CSEET students may be under 18, verifiable parental
                consent and age-gating procedures under India&apos;s DPDP rules
                are pending legal review.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                5. Account deletion, audit logs &amp; contact
              </h2>
              <p>
                Student accounts can be permanently deleted anytime under{" "}
                <Link href="/settings/subjects" className="text-primary-text underline">
                  Manage subjects → Delete account
                </Link>
                , which removes your login, profile, subject selections, and
                stored files. Moderation audit logs (recording who approved,
                rejected, blocked, or deleted an item, and when) are retained
                for accountability without keeping your login account. For
                privacy questions, write to{" "}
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
              Draft terms of use
            </Link>{" "}
            and{" "}
            <Link href="/copyright" className="text-primary-text underline">
              Copyright &amp; takedown info
            </Link>
            .
          </div>
        </div>
      </Container>
    </>
  );
}
