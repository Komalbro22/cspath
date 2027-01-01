"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { ConfirmDeleteButton, PublishSwitch } from "./AdminPrimitives";
import { formatISTDate } from "@/lib/date";
import {
  COURSE_TAG_LABELS,
  UPDATE_CATEGORIES,
  UPDATE_COURSE_TAGS,
  type UpdateFaqItem,
  type UpdateInternalLink,
  type UpdateKeyDate,
} from "@/lib/updates";
import {
  deleteUpdateAction,
  previewUpdateHtmlAction,
  saveUpdateAction,
  toggleUpdateStatusAction,
} from "@/lib/supabase/updatesActions";
import { slugify } from "@/lib/validation";

export interface AdminUpdateItem {
  id: string;
  slug: string;
  title: string;
  summary: string;
  quick_answer: string;
  body_html: string;
  category: string;
  course_tag: string;
  source_name: string;
  source_url: string;
  published_at: string | null;
  author_name: string;
  seo_title: string;
  seo_description: string;
  faq: UpdateFaqItem[];
  key_dates: UpdateKeyDate[];
  internal_links: UpdateInternalLink[];
  status: "draft" | "published";
  featured_image_url: string | null;
  updated_at: string;
}

function UpdateEditorForm({
  existing,
  onDone,
}: {
  existing?: AdminUpdateItem;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(existing?.title ?? "");
  const [slug, setSlug] = useState(existing?.slug ?? "");
  const [slugEdited, setSlugEdited] = useState(Boolean(existing));
  const [summary, setSummary] = useState(existing?.summary ?? "");
  const [quickAnswer, setQuickAnswer] = useState(existing?.quick_answer ?? "");
  const [bodyHtml, setBodyHtml] = useState(existing?.body_html ?? "");
  const [category, setCategory] = useState(existing?.category ?? UPDATE_CATEGORIES[0]);
  const [courseTag, setCourseTag] = useState(existing?.course_tag ?? "all");
  const [sourceName, setSourceName] = useState(existing?.source_name ?? "ICSI");
  const [sourceUrl, setSourceUrl] = useState(existing?.source_url ?? "");
  const [authorName, setAuthorName] = useState(existing?.author_name ?? "CS Path Editorial");
  const [seoTitle, setSeoTitle] = useState(existing?.seo_title ?? "");
  const [seoDescription, setSeoDescription] = useState(existing?.seo_description ?? "");
  const [featuredImageUrl, setFeaturedImageUrl] = useState(existing?.featured_image_url ?? "");
  const [status, setStatus] = useState<"draft" | "published">(existing?.status ?? "draft");
  const [keyDates, setKeyDates] = useState<UpdateKeyDate[]>(existing?.key_dates ?? []);
  const [faq, setFaq] = useState<UpdateFaqItem[]>(existing?.faq ?? []);
  const [internalLinks, setInternalLinks] = useState<UpdateInternalLink[]>(
    existing?.internal_links ?? []
  );
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [feedback, setFeedback] = useState<{ ok?: string; error?: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slugEdited) setSlug(slugify(val));
  };

  const handlePreview = async () => {
    setFeedback(null);
    setPreviewing(true);
    try {
      const res = await previewUpdateHtmlAction(bodyHtml);
      if (res.error) setFeedback({ error: res.error });
      else setPreviewHtml(res.html ?? "");
    } finally {
      setPreviewing(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await saveUpdateAction({
        id: existing?.id,
        slug: slug || title,
        title,
        summary,
        quickAnswer,
        bodyHtml,
        category,
        courseTag,
        sourceName,
        sourceUrl,
        authorName,
        seoTitle,
        seoDescription,
        faq,
        keyDates,
        internalLinks,
        status,
        featuredImageUrl: featuredImageUrl || null,
      });

      if (res.error) {
        setFeedback({ error: res.error });
      } else {
        setFeedback({ ok: res.message ?? "Saved." });
        if (!existing) {
          setTitle("");
          setSlug("");
          setSlugEdited(false);
          setSummary("");
          setQuickAnswer("");
          setBodyHtml("");
          setSourceUrl("");
          setSeoTitle("");
          setSeoDescription("");
          setFeaturedImageUrl("");
          setKeyDates([]);
          setFaq([]);
          setInternalLinks([]);
          setPreviewHtml(null);
        }
        onDone?.();
        router.refresh();
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-xs font-semibold text-ink-muted sm:col-span-2">
          <span>Title * (keyword-first, e.g. ICSI CSEET June 2027 Exam Dates Announced…)</span>
          <input
            type="text"
            required
            minLength={5}
            maxLength={180}
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink"
          />
        </label>

        <label className="block space-y-1 text-xs font-semibold text-ink-muted">
          <span>URL slug * (saves 308 redirect if changed after publishing)</span>
          <input
            type="text"
            required
            value={slug}
            onChange={(e) => {
              setSlugEdited(true);
              setSlug(e.target.value);
            }}
            className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 font-mono text-xs font-normal text-ink"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1 text-xs font-semibold text-ink-muted">
            <span>Category *</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-xs font-normal text-ink"
            >
              {UPDATE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 text-xs font-semibold text-ink-muted">
            <span>Course tag</span>
            <select
              value={courseTag}
              onChange={(e) => setCourseTag(e.target.value)}
              className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-xs font-normal text-ink"
            >
              {UPDATE_COURSE_TAGS.map((t) => (
                <option key={t} value={t}>
                  {COURSE_TAG_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-1 text-xs font-semibold text-ink-muted">
          <span>Official source name *</span>
          <input
            type="text"
            required
            maxLength={120}
            value={sourceName}
            onChange={(e) => setSourceName(e.target.value)}
            placeholder="ICSI Announcement"
            className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink"
          />
        </label>

        <label className="block space-y-1 text-xs font-semibold text-ink-muted">
          <span>Official source URL * (mandatory, https://...)</span>
          <input
            type="url"
            required
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://www.icsi.edu/..."
            className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink"
          />
        </label>
      </div>

      <label className="block space-y-1 text-xs font-semibold text-ink-muted">
        <span>Quick answer box (40–60 words direct answer first — lifted by AI search)</span>
        <textarea
          rows={2}
          maxLength={600}
          value={quickAnswer}
          onChange={(e) => setQuickAnswer(e.target.value)}
          className="w-full rounded-xl border border-border-strong bg-bg p-3 text-sm font-normal text-ink"
        />
      </label>

      <label className="block space-y-1 text-xs font-semibold text-ink-muted">
        <span>Summary (1–2 lines for listing cards &amp; RSS)</span>
        <textarea
          rows={2}
          maxLength={360}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          className="w-full rounded-xl border border-border-strong bg-bg p-3 text-sm font-normal text-ink"
        />
      </label>

      <label className="block space-y-1 text-xs font-semibold text-ink-muted">
        <span>Body HTML * (sanitized server-side; same cs-study-note styling)</span>
        <textarea
          rows={8}
          required
          value={bodyHtml}
          onChange={(e) => setBodyHtml(e.target.value)}
          placeholder="<h2>What ICSI Announced</h2><p>...</p>"
          className="w-full rounded-xl border border-border-strong bg-bg p-3 font-mono text-xs font-normal text-ink"
        />
      </label>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={previewing}
          onClick={handlePreview}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer"
        >
          {previewing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Preview sanitized HTML
        </button>
      </div>

      {previewHtml !== null && (
        <div className="rounded-2xl border border-border bg-bg p-4 space-y-2">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-primary-text">
              Sanitized preview
            </span>
            <button
              type="button"
              onClick={() => setPreviewHtml(null)}
              className="text-xs text-ink-muted hover:text-ink cursor-pointer"
            >
              Hide
            </button>
          </div>
          <div
            className="cs-study-note text-sm"
            dangerouslySetInnerHTML={{ __html: previewHtml }}
          />
        </div>
      )}

      {/* Key dates repeater */}
      <div className="rounded-2xl border border-border bg-bg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Key dates ({keyDates.length})
          </p>
          <button
            type="button"
            onClick={() => setKeyDates((p) => [...p, { label: "", date: "" }])}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-border-strong bg-surface px-2.5 text-xs font-semibold text-ink cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add date
          </button>
        </div>
        {keyDates.map((kd, idx) => (
          <div key={idx} className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Event (e.g. Last date to apply)"
              value={kd.label}
              onChange={(e) =>
                setKeyDates((p) =>
                  p.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x))
                )
              }
              className="h-9 flex-1 min-w-[160px] rounded-lg border border-border-strong bg-surface px-3 text-xs text-ink"
            />
            <input
              type="text"
              placeholder="Date (e.g. 25 Mar 2027)"
              value={kd.date}
              onChange={(e) =>
                setKeyDates((p) =>
                  p.map((x, i) => (i === idx ? { ...x, date: e.target.value } : x))
                )
              }
              className="h-9 w-40 rounded-lg border border-border-strong bg-surface px-3 text-xs text-ink"
            />
            <button
              type="button"
              onClick={() => setKeyDates((p) => p.filter((_, i) => i !== idx))}
              aria-label="Remove date"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-danger cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      {/* FAQ repeater */}
      <div className="rounded-2xl border border-border bg-bg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            FAQ items ({faq.length}) — outputs FAQPage JSON-LD
          </p>
          <button
            type="button"
            onClick={() => setFaq((p) => [...p, { q: "", a: "" }])}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-border-strong bg-surface px-2.5 text-xs font-semibold text-ink cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add FAQ
          </button>
        </div>
        {faq.map((item, idx) => (
          <div key={idx} className="space-y-2 rounded-xl border border-border bg-surface p-3">
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Question"
                value={item.q}
                onChange={(e) =>
                  setFaq((p) =>
                    p.map((x, i) => (i === idx ? { ...x, q: e.target.value } : x))
                  )
                }
                className="h-9 flex-1 rounded-lg border border-border-strong bg-bg px-3 text-xs text-ink"
              />
              <button
                type="button"
                onClick={() => setFaq((p) => p.filter((_, i) => i !== idx))}
                aria-label="Remove FAQ"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-bg text-danger cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <textarea
              rows={2}
              placeholder="Direct answer"
              value={item.a}
              onChange={(e) =>
                setFaq((p) =>
                  p.map((x, i) => (i === idx ? { ...x, a: e.target.value } : x))
                )
              }
              className="w-full rounded-lg border border-border-strong bg-bg p-2.5 text-xs text-ink"
            />
          </div>
        ))}
      </div>

      {/* Internal links repeater */}
      <div className="rounded-2xl border border-border bg-bg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Internal study links ({internalLinks.length})
          </p>
          <button
            type="button"
            onClick={() => setInternalLinks((p) => [...p, { label: "", href: "/courses/" }])}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-border-strong bg-surface px-2.5 text-xs font-semibold text-ink cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add link
          </button>
        </div>
        {internalLinks.map((lnk, idx) => (
          <div key={idx} className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Label (e.g. Executive Paper 2)"
              value={lnk.label}
              onChange={(e) =>
                setInternalLinks((p) =>
                  p.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x))
                )
              }
              className="h-9 flex-1 min-w-[160px] rounded-lg border border-border-strong bg-surface px-3 text-xs text-ink"
            />
            <input
              type="text"
              placeholder="/courses/executive/..."
              value={lnk.href}
              onChange={(e) =>
                setInternalLinks((p) =>
                  p.map((x, i) => (i === idx ? { ...x, href: e.target.value } : x))
                )
              }
              className="h-9 flex-1 min-w-[160px] rounded-lg border border-border-strong bg-surface px-3 font-mono text-xs text-ink"
            />
            <button
              type="button"
              onClick={() => setInternalLinks((p) => p.filter((_, i) => i !== idx))}
              aria-label="Remove link"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-danger cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      {/* SEO & Meta */}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-xs font-semibold text-ink-muted">
          <span>SEO title ({seoTitle.length}/60 recommended)</span>
          <input
            type="text"
            maxLength={75}
            value={seoTitle}
            onChange={(e) => setSeoTitle(e.target.value)}
            className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink"
          />
        </label>
        <label className="block space-y-1 text-xs font-semibold text-ink-muted">
          <span>Author name</span>
          <input
            type="text"
            maxLength={120}
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink"
          />
        </label>
        <label className="block space-y-1 text-xs font-semibold text-ink-muted sm:col-span-2">
          <span>SEO description ({seoDescription.length}/160 recommended)</span>
          <textarea
            rows={2}
            maxLength={180}
            value={seoDescription}
            onChange={(e) => setSeoDescription(e.target.value)}
            className="w-full rounded-xl border border-border-strong bg-bg p-3 text-sm font-normal text-ink"
          />
        </label>
        <label className="block space-y-1 text-xs font-semibold text-ink-muted sm:col-span-2">
          <span>Featured image URL (optional, https://...)</span>
          <input
            type="url"
            value={featuredImageUrl}
            onChange={(e) => setFeaturedImageUrl(e.target.value)}
            className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as "draft" | "published")}
          className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm font-semibold text-ink"
        >
          <option value="draft">Save as Draft</option>
          <option value="published">Publish immediately</option>
        </select>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
        >
          {isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="h-4 w-4" aria-hidden="true" />
          )}
          {existing ? "Save changes" : "Create update"}
        </button>
      </div>

      {feedback?.error && (
        <p role="alert" className="text-xs font-semibold text-danger">
          {feedback.error}
        </p>
      )}
      {feedback?.ok && (
        <p role="status" className="inline-flex items-center gap-1 text-xs font-semibold text-success-text">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {feedback.ok}
        </p>
      )}
    </form>
  );
}

export function UpdatesAdminClient({
  updates,
  tableReady,
}: {
  updates: AdminUpdateItem[];
  tableReady: boolean;
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      {!tableReady ? (
        <div
          role="alert"
          className="rounded-2xl border border-border bg-accent-soft px-4 py-3 text-sm text-ink"
        >
          Run <code>supabase/migrations/20270101000900_updates_section.sql</code>{" "}
          in Supabase SQL Editor first.
        </div>
      ) : (
        <section className="rounded-3xl border border-border bg-surface p-6 space-y-4">
          <h2 className="text-xl font-bold text-ink">Publish new ICSI update</h2>
          <UpdateEditorForm />
        </section>
      )}

      <section className="overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border bg-surface-muted/60 px-6 py-4">
          <h2 className="text-base font-bold text-ink">All updates</h2>
          <span className="text-xs font-semibold text-ink-muted tabular-nums">
            {updates.length} total
          </span>
        </div>

        {updates.length === 0 ? (
          <p className="p-6 text-sm text-ink-muted">
            No updates created yet. Add your first verified ICSI announcement above.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {updates.map((u) => (
              <li key={u.id} className="p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      <span className="rounded bg-surface-muted px-2 py-0.5 font-semibold">
                        {u.category}
                      </span>
                      <span className="rounded bg-primary-soft px-2 py-0.5 font-semibold text-primary-text">
                        {COURSE_TAG_LABELS[u.course_tag as keyof typeof COURSE_TAG_LABELS] ?? u.course_tag}
                      </span>
                      <span className="tabular-nums">
                        Updated {formatISTDate(u.updated_at)}
                      </span>
                    </div>
                    <p className="text-base font-bold text-ink break-words">
                      {u.title}
                    </p>
                    <p className="font-mono text-xs text-ink-muted">
                      /updates/{u.slug}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={`/updates/${u.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-border-strong bg-bg px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
                    >
                      View
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                    <PublishSwitch
                      published={u.status === "published"}
                      label={`Publish ${u.title}`}
                      onToggle={async (next) => {
                        const res = await toggleUpdateStatusAction(
                          u.id,
                          u.slug,
                          next ? "published" : "draft"
                        );
                        if (res.ok) router.refresh();
                        return res;
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setEditingId(editingId === u.id ? null : u.id)}
                      className="inline-flex h-8 items-center rounded-lg border border-border-strong bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer"
                    >
                      {editingId === u.id ? "Close" : "Edit"}
                    </button>
                    <ConfirmDeleteButton
                      itemName={u.title}
                      cascadeWarning="Removes this update and its slug redirects permanently."
                      onConfirm={async () => {
                        const res = await deleteUpdateAction(u.id, u.slug);
                        if (res.ok) router.refresh();
                        return res;
                      }}
                    />
                  </div>
                </div>

                {editingId === u.id && (
                  <div className="border-t border-border pt-4">
                    <UpdateEditorForm
                      existing={u}
                      onDone={() => setEditingId(null)}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
