# CS Path Content & Community Management API (`/api/v1`)

Scoped, audited REST API built for **Muse AI** and automation — without ever exposing `SUPABASE_SECRET_KEY` (kept strictly server-side in Vercel).

## 1. Quick Start for Muse AI
1. Go to **`https://www.cspath.in/admin/api-keys`** (admin only).
2. Click the **`Muse AI (Full Content + Mod)`** preset button (grants every content, updates, moderation, points, and role scope below — **except** `admin:*`, keeping `admin` SQL-only).
3. Enter a name like `Muse AI`, click **Generate API key**, and copy the `csp_live_...` key (**shown once only** — DB stores only the SHA-256 hash).
4. Send on every request:
   ```http
   Authorization: Bearer csp_live_<your-key>
   ```

### Safety Guarantees
- **Zero emails / PII** are returned by any `/api/v1/*` endpoint (display names only).
- **`admin` role is locked** — `PATCH /api/v1/users/:id/role` can only assign `student`, `contributor`, `top_contributor`, or `moderator`.
- **No self-approval** — API cannot approve a submission owned by the key creator.
- **Every write** sanitizes HTML, invalidates public caches + RSS + `sitemap.xml`, and logs an audit entry in `public.admin_logs`.
- **Optional `Idempotency-Key` header** (`8–128` chars) on all `POST` endpoints prevents duplicate creates/awards (`409` if same key is reused with a different payload).

---

## 2. All Available Scopes
| Scope | Grants |
| :--- | :--- |
| `courses:read` | List courses & papers (discover IDs/slugs) |
| `chapters:read` / `chapters:write` | List, get, create & update chapters (saves 308 redirect on published slug change) |
| `notes:read` / `notes:write` | Reference PDF / external link notes |
| `study_notes:read` / `study_notes:write` | Formatted chapter study notes (`POST` upserts by `chapter_id`) |
| `questions:read` / `questions:write` | Descriptive Q&A with hidden answers |
| `formats:read` / `formats:write` | Drafting formats (`/formats`) |
| `quiz_questions:read` / `quiz_questions:write` | 4-option MCQs (graded server-side) |
| `lectures:read` / `lectures:write` | YouTube lectures (video ID only + optional start/end clips) |
| `updates:read` / `updates:write` | Verified ICSI updates / blog (`source_url` mandatory, FAQ + Key Dates + Internal Links) |
| `submissions:read` / `submissions:write` | Read community queue (no emails) & approve/reject (`approve` creates live lecture + awards points + syncs role) |
| `reports:read` / `reports:write` | Read reported content (no emails) & resolve `keep`/`remove` (optional `helpful_report: true` awards `+5` pts; `remove` revokes abuse points) |
| `contributors:read` / `contributors:write` | Read `/contributors` leaderboard & `contributor_points` ledger, and append ledger entries (`POST`) |
| `roles:write` | Grant/revoke `student`, `contributor`, `top_contributor`, `moderator` (`admin` is SQL-only) |
| `analytics:read` | Aggregate content, student, moderation, community & quiz stats (zero PII) |
| `admin:*` | Full wildcard across all scopes above |

*(Note: `<resource>:write` automatically implies `<resource>:read`.)*

---

## 3. Complete Endpoint Map (`https://www.cspath.in/api/v1`)

### Syllabus Discovery (Read-Only)
- `GET /api/v1/courses` (`courses:read`)
- `GET /api/v1/papers?course_id=<uuid>` (`courses:read`)

### Content CRUD (`chapters`, `notes`, `study_notes`, `questions`, `formats`, `quiz_questions`, `lectures`, `updates`)
- `GET /api/v1/:resource` — query params: `search`, `chapter_id`, `paper_id` (`chapters`), `published` (`true`/`false`), `include_body=true` (slim by default), `page`, `page_size` (1–100)
- `POST /api/v1/:resource` — create (or upsert by `chapter_id` for `study_notes`); supports `Idempotency-Key`
- `GET /api/v1/:resource/:id` — full single item by UUID
- `PATCH /api/v1/:resource/:id` — partial update

### Community Moderation, Points & Roles
- `GET /api/v1/submissions?status=pending|approved|rejected|hidden|all&kind=lecture|pdf|link|all&flagged_spam=true&chapter_id=<uuid>` (`submissions:read`)
- `POST /api/v1/submissions/:id/review` (`submissions:write`, supports `Idempotency-Key`)
  - Body: `{ "decision": "approve" | "reject", "reason": "required on reject" }`
  - Approving a `lecture` automatically publishes it with faculty credit + `"Suggested by <name>"`, awards ledger points (`+10` lecture / `+20` notes / `+5` first bonus), and promotes `student → contributor → top_contributor`.
- `GET /api/v1/reports?status=open|resolved_kept|resolved_removed|all&kind=copyright|error|spam|other|all` (`reports:read`)
- `POST /api/v1/reports/:id/resolve` (`reports:write`, supports `Idempotency-Key`)
  - Body: `{ "resolution": "keep" | "remove", "note": "optional", "helpful_report": true|false }`
- `GET /api/v1/contributors?period=all_time|month` (`contributors:read`) — Top 50 all-time / Top 10 this month (no emails!)
- `GET /api/v1/contributor_points?user_id=<uuid>` (`contributors:read`) — append-only points ledger
- `POST /api/v1/contributor_points` (`contributors:write`, supports `Idempotency-Key`)
  - Body: `{ "user_id": "<uuid>", "points": 10, "reason": "helpful_correction", "ref_id": "optional-ref" }` (`-500..500`, non-zero)
- `PATCH /api/v1/users/:id/role` (`roles:write`)
  - Body: `{ "role": "student" | "contributor" | "top_contributor" | "moderator", "reason": "optional" }`

### Aggregate Analytics
- `GET /api/v1/analytics/summary` (`analytics:read`) — counts of courses, papers, chapters, notes, study_notes, questions, formats, quiz_questions, lectures, updates (published/draft), students, pending submissions & lecture suggestions, open reports, contributors with points, total points awarded, and quiz attempts.

---

## 4. Field-Level Error Format
```json
{
  "error": {
    "code": "validation_error",
    "message": "Validation failed.",
    "fields": {
      "source_url": "Official source URL (https://...) is mandatory."
    }
  }
}
```
Common statuses: `200`, `201`, `400`, `401`, `403`, `404`, `409` (unique or idempotency conflict), `422` (field validation), `500`, `503`.

---

## 5. Quick `curl` Examples for Muse AI
```bash
# 1. Analytics snapshot
curl -H "Authorization: Bearer $CSPATH_API_KEY" \
  "https://www.cspath.in/api/v1/analytics/summary"

# 2. Publish a verified ICSI update (see UPDATES_GUIDE.md for SEO rules)
curl -X POST "https://www.cspath.in/api/v1/updates" \
  -H "Authorization: Bearer $CSPATH_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: icsi-update-2027-001" \
  -d '{
    "title": "ICSI CSEET June 2027 Exam Dates Announced — Registration, Last Date",
    "category": "Exam Dates",
    "course_tag": "cseet",
    "source_name": "ICSI Notification",
    "source_url": "https://www.icsi.edu/",
    "quick_answer": "ICSI announced the June 2027 CSEET exam dates...",
    "body_html": "<h2>What ICSI Announced</h2><p>...</p>",
    "key_dates": [{"label": "Last date", "date": "15 April 2027"}],
    "faq": [{"q": "Who can apply?", "a": "Class 12 passed or appearing students."}],
    "status": "draft"
  }'

# 3. Approve a student lecture suggestion (publishes lecture + awards +10/+5 pts)
curl -X POST "https://www.cspath.in/api/v1/submissions/<SUBMISSION_UUID>/review" \
  -H "Authorization: Bearer $CSPATH_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "decision": "approve" }'

# 4. Resolve a copyright report & reward helpful reporter
curl -X POST "https://www.cspath.in/api/v1/reports/<REPORT_UUID>/resolve" \
  -H "Authorization: Bearer $CSPATH_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "resolution": "remove", "note": "Confirmed duplicate", "helpful_report": true }'

# 5. Grant moderator role to a trusted top contributor
curl -X PATCH "https://www.cspath.in/api/v1/users/<USER_UUID>/role" \
  -H "Authorization: Bearer $CSPATH_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "role": "moderator", "reason": "Consistent quality reviews" }'
```
