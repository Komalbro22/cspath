import assert from "node:assert/strict";
import {
  buildUpdateJsonLd,
  buildUpdateSeoMeta,
  buildUpdatesRssXml,
  escapeXml,
  isUpdateCategory,
  isUpdateCourseTag,
  normalizeFaqItems,
  normalizeInternalLinks,
  normalizeKeyDates,
} from "../lib/updates.ts";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

test("isUpdateCategory & isUpdateCourseTag accept only valid enum values", () => {
  assert.equal(isUpdateCategory("Exam Dates"), true);
  assert.equal(isUpdateCategory("Syllabus & Amendments"), true);
  assert.equal(isUpdateCategory("Rumours"), false);
  assert.equal(isUpdateCourseTag("cseet"), true);
  assert.equal(isUpdateCourseTag("all"), true);
  assert.equal(isUpdateCourseTag("ca_final"), false);
});

test("normalizers filter invalid FAQ, key_dates, and external internal_links", () => {
  assert.deepEqual(
    normalizeFaqItems([{ q: "When?", a: "June 2027" }, { q: "", a: "bad" }]),
    [{ q: "When?", a: "June 2027" }]
  );
  assert.deepEqual(
    normalizeKeyDates([{ label: "Last date", date: "25 Mar 2027" }, { label: "Empty", date: "" }]),
    [{ label: "Last date", date: "25 Mar 2027" }]
  );
  assert.deepEqual(
    normalizeInternalLinks([
      { label: "Executive", href: "/courses/executive" },
      { label: "Evil", href: "https://evil.com" },
      { label: "Proto", href: "//evil.com" },
    ]),
    [{ label: "Executive", href: "/courses/executive" }]
  );
});

test("escapeXml and buildUpdatesRssXml produce valid escaped RSS 2.0 XML", () => {
  assert.equal(escapeXml(`A & B <"C">`), `A &amp; B &lt;&quot;C&quot;&gt;`);
  const xml = buildUpdatesRssXml("https://www.cspath.in", [
    {
      slug: "icsi-june-2027-dates",
      title: "ICSI June 2027 Dates & Fees",
      summary: "Official schedule released.",
      category: "Exam Dates",
      published_at: "2027-01-01T10:00:00Z",
      updated_at: "2027-01-01T10:00:00Z",
    },
  ]);
  assert.ok(xml.includes(`<rss version="2.0"`));
  assert.ok(xml.includes(`ICSI June 2027 Dates &amp; Fees`));
  assert.ok(xml.includes(`https://www.cspath.in/updates/icsi-june-2027-dates`));
});

test("buildUpdateJsonLd emits NewsArticle, BreadcrumbList, and FAQPage", () => {
  const blocks = buildUpdateJsonLd("https://www.cspath.in", "CS Path", {
    slug: "sample-update",
    title: "ICSI CSEET June 2027 Dates Announced",
    summary: "Quick summary of exam schedule.",
    quick_answer: "ICSI released June 2027 dates.",
    category: "Exam Dates",
    author_name: "CS Path Editorial",
    source_url: "https://www.icsi.edu",
    published_at: "2027-01-01T10:00:00Z",
    updated_at: "2027-01-02T10:00:00Z",
    featured_image_url: null,
    faq: [{ q: "What is the last date?", a: "25 March 2027." }],
  });
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0]["@type"], "NewsArticle");
  assert.equal(blocks[1]["@type"], "BreadcrumbList");
  assert.equal(blocks[2]["@type"], "FAQPage");
});

test("buildUpdateSeoMeta enforces <=60 char title and <=160 char description", () => {
  const meta = buildUpdateSeoMeta({
    title: "A very long headline that clearly exceeds sixty characters for Google Search results",
    seo_title: "",
    summary: "S".repeat(220),
    quick_answer: "",
    seo_description: "",
  });
  assert.ok(meta.title.length <= 60);
  assert.ok(meta.description.length <= 160);
});

console.log(`\nAll ${passed} updates & SEO tests passed!`);
