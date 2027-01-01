# CS Path Updates Editorial & API Guide

How to write, verify, publish, and update ICSI announcements on **`cspath.in/updates`** (both from `/admin/updates` and via the REST API at `/api/v1/updates`).

---

## 1. Non-Negotiable Editorial Rules
1. **Verified official sources ONLY.** Every update must link directly to an official ICSI announcement/notification PDF or portal page (`source_url` is mandatory in both the database and API). Never publish Telegram rumours, guesses, or unverified exam claims.
2. **Update in place when dates extend.** If ICSI extends a registration or form deadline, **do NOT publish a duplicate article**. Edit the existing update using the same `slug` — CS Path automatically bumps `updated_at` and displays **`Updated on <date>`**.
3. **Never delete/rename a published slug casually.** If you must change a published article's slug, CS Path automatically saves a permanent **`308`** redirect in `public.update_slug_redirects`.

---

## 2. Title & Structure Formula (SEO + AI-SEO)
- **Title format (keyword-first):**
  - Good: `"ICSI CSEET June 2027 Exam Dates Announced — Registration, Fees, Last Date"`
  - Avoid: `"Big Update! Check This Out"`
- **SEO Title:** ≤ 60 characters (Google SERP clean fit).
- **SEO Description:** 150–160 characters summarizing who it affects, the deadline, and action required.
- **Quick Answer box:** **40–60 words**, direct factual answer first (dates, who is affected, official deadline). This is what Google AI Overviews, Perplexity, and ChatGPT cite first.
- **Key Dates table:** Add every important deadline (`label` + `date`, e.g. `"Last date without late fee"` → `"25 March 2027"`).
- **Body HTML (`600–1,200 words`, simple student English):**
  1. `<h2>What ICSI Announced</h2>` — clear overview.
  2. `<h2>Who Is Affected</h2>` — CSEET / Executive / Professional eligibility.
  3. `<h2>Step-by-Step: What You Should Do Now</h2>` — numbered action list.
  4. `<h2>Fees / Important Rules</h2>` — concise table if applicable.
- **Internal study links:** Link directly to relevant CS Path courses/papers/chapters (e.g. `/courses/executive/company-law-and-practice`).
- **FAQ (`3–5` items):** Short, direct Q&A — automatically output as **`FAQPage` JSON-LD** schema.

---

## 3. Publishing via API (`/api/v1/updates` — for Muse / automation)

Issue a scoped key at **`/admin/api-keys`** with **`updates:read`** / **`updates:write`** scope.

### Required & optional fields
| Field | Required | Notes |
| :--- | :---: | :--- |
| `title` | Yes | 5–180 chars, keyword-first |
| `slug` | No | Auto-generated from `title` if omitted; unique |
| `category` | Yes | One of: `ICSI Announcements`, `Exam Dates`, `Registration & Forms`, `Results`, `Syllabus & Amendments`, `Student Guides` |
| `course_tag` | No | `all` (default), `cseet`, `executive`, or `professional` |
| `source_name` | No | Defaults to `"ICSI"` |
| `source_url` | **Yes** | Valid official `http(s)` URL |
| `summary` | No | 1–2 lines for cards & RSS |
| `quick_answer` | No | 40–60 word direct answer for AI search |
| `body_html` | Yes | Sanitized server-side (`<h2>`, `<p>`, `<ul>`, `<table>`, etc.) |
| `key_dates` | No | `[{ "label": "...", "date": "..." }]` |
| `faq` | No | `[{ "q": "...", "a": "..." }]` (renders + emits `FAQPage` JSON-LD) |
| `internal_links` | No | `[{ "label": "...", "href": "/courses/..." }]` (internal paths only) |
| `seo_title` | No | ≤ 60 chars recommended |
| `seo_description` | No | 150–160 chars recommended |
| `status` | No | `"draft"` (default) or `"published"` |
| `featured_image_url` | No | Optional `https://` image URL (lazy-loaded) |

### Example `POST` (with `Idempotency-Key`)
```bash
curl -X POST "https://www.cspath.in/api/v1/updates" \
  -H "Authorization: Bearer $CSPATH_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: icsi-cseet-june-2027-001" \
  -d '{
    "title": "ICSI CSEET June 2027 Exam Dates Announced — Registration, Last Date",
    "category": "Exam Dates",
    "course_tag": "cseet",
    "source_name": "ICSI Official Notification",
    "source_url": "https://www.icsi.edu/",
    "summary": "ICSI released the June 2027 CSEET exam schedule and registration deadlines.",
    "quick_answer": "ICSI has announced the CSEET June 2027 exam dates. Eligible candidates must complete online registration on the official ICSI portal before the notified deadline.",
    "body_html": "<h2>What ICSI Announced</h2><p>...</p>",
    "key_dates": [{"label": "Registration closes", "date": "15 April 2027"}],
    "faq": [{"q": "Who can apply for CSEET June 2027?", "a": "Students who have passed or are appearing in Class 12."}],
    "status": "draft"
  }'
```

### Example `PATCH` (when ICSI extends a date — keep the same ID/slug!)
```bash
curl -X PATCH "https://www.cspath.in/api/v1/updates/<UPDATE_UUID>" \
  -H "Authorization: Bearer $CSPATH_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "key_dates": [{"label": "Extended registration deadline", "date": "22 April 2027"}],
    "quick_answer": "Updated: ICSI extended the CSEET June 2027 registration deadline to 22 April 2027.",
    "status": "published"
  }'
```
Every `POST`/`PATCH` automatically sanitizes HTML, invalidates public caches, updates **`/updates/rss.xml`** and **`/sitemap.xml`**, and writes an audit record in `/admin/logs`.
