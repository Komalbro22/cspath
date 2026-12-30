import type { Metadata } from "next";
import Link from "next/link";
import { Container, DraftBanner, PageHeader } from "@/components/ui/Primitives";
import { siteConfig } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Privacy Policy (Draft)",
  description:
    "Draft privacy policy for CS Path, marked for legal review before launch.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Draft · Pending legal review"
        title="Privacy Policy"
        description={`Last updated: ${siteConfig.lastPolicyUpdate}. This draft must be reviewed before collecting student data.`}
      />

      <Container className="py-12 md:py-16">
        <div className="max-w-3xl space-y-8">
          <DraftBanner title="Draft — pending legal review">
            There is currently no database, login, analytics cookies, or
            tracking backend. The text below outlines the planned approach for
            future versions and must be reviewed against applicable Indian law
            (including the Digital Personal Data Protection Act, 2023) before
            accounts go live.
          </DraftBanner>

          <article className="space-y-8 text-ink-muted leading-relaxed">
            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                1. Local storage used today
              </h2>
              <p>
                Only your light/dark theme choice is stored locally in your
                browser (<code className="text-ink">localStorage</code>). No
                personal information is sent to a server.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                2. Planned data collection (future versions)
              </h2>
              <p>
                When student accounts launch, CS Path plans to collect only the
                minimum needed for study tracking: basic account details,
                selected course/papers, target exam attempt, study hours, and
                progress logs.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                3. Students under 18 (DPDP review item)
              </h2>
              <p>
                {/* TODO: Define verifiable parental consent process before registration opens. */}
                Because some CSEET students may be under 18, the verifiable
                parental consent and age-gating process required under
                India&apos;s DPDP rules will be finalized before account
                registration opens.
              </p>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xl font-bold text-ink">
                4. Data deletion &amp; contact
              </h2>
              <p>
                Students will be able to delete their account and study history
                from settings once accounts exist. For questions about this
                draft, contact{" "}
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
