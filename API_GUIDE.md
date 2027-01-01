# CS Path Content Management API (`/api/v1`)

Scoped, audited REST API for managing CS Path content without exposing `SUPABASE_SECRET_KEY` (the service-role key stays strictly server-side inside Vercel).

## 1. Authentication & Security
- Issue keys from **`/admin/api-keys`** (admin-only).
- Raw keys are prefixed `csp_live_...` and shown **once** at creation. Only the **SHA-256 hash** and a short display prefix are stored in `public.api_keys`.
- Pass on every request via header:
  ```http
  Authorization: Bearer csp_live_<your-key>
  ```
- Every successful write (`POST` / `PATCH`) automatically:
  1. Sanitizes HTML (`study_notes`, `questions`, `quiz_questions`).
  2. Invalidates public caches and `sitemap.xml` (`revalidateTag("public-content")`).
  3. Writes an audit entry to `public.admin_logs` showing the key name & prefix.
- Revoking a key in `/admin/api-keys` immediately returns `401`.

### Available Scopes
| Scope | Grants |
| :--- | :--- |
| `chapters:read` / `chapters:write` | Read / create & update chapters |
| `notes:read` / `notes:write` | Read / create & update reference PDF/link notes |
| `study_notes:read` / `study_notes:write` | Read / upsert & update HTML study notes |
| `questions:read` / `questions:write` | Read / create & update descriptive practice questions |
| `quiz_questions:read` / `quiz_questions:write` | Read / create & update 4-option MCQs |
| `lectures:read` / `lectures:write` | Read / create & update YouTube lectures (incl. start/end clips) |
| `analytics:read` | Read-only aggregate summary (zero emails / PII) |
| `admin:*` | Full access to all endpoints above |

*(Note: `<resource>:write` automatically implies `<resource>:read`.)*

---

## 2. Common Query Parameters (`GET /api/v1/<resource>`)
| Param | Default | Description |
| :--- | :--- | :--- |
| `search` | `""` | Case-insensitive substring match (`title`, or `question_html` for Qs/MCQs) |
| `chapter_id` | — | Filter by chapter UUID (all resources except `chapters`) |
| `paper_id` | — | Filter by paper UUID (`chapters` only) |
| `published` | all | `true` or `false` |
| `include_body` | `false` | Slim mode by default (omits heavy HTML/options); pass `include_body=true` or `slim=false` for full rows |
| `page` | `1` | 1-indexed page number |
| `page_size` | `25` | `1`–`100` |

---

## 3. Idempotency (`POST` Requests)
Send an optional header **`Idempotency-Key`** (`8–128` characters) on any `POST /api/v1/<resource>`:
- **First request:** executes write, stores canonical request SHA-256 hash + status + JSON body in `public.api_idempotency_keys`.
- **Exact retry (same key + same payload):** returns the saved response immediately with header `Idempotent-Replayed: true` (no duplicate created!).
- **Conflicting retry (same key + different payload):** returns **`409 Conflict`** (`idempotency_conflict`).

---

## 4. Endpoints & Field Reference

Base URL: `https://www.cspath.in/api/v1`

| Method | Path | Scope | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/:resource` | `<resource>:read` | Paginated list (slim by default) |
| `POST` | `/api/v1/:resource` | `<resource>:write` | Create (or upsert for `study_notes`); supports `Idempotency-Key` |
| `GET` | `/api/v1/:resource/:id` | `<resource>:read` | Full single item by UUID |
| `PATCH` | `/api/v1/:resource/:id` | `<resource>:write` | Partial update |
| `GET` | `/api/v1/analytics/summary` | `analytics:read` | Aggregate counts only (zero PII) |

### Resource Fields (`POST` / `PATCH`)

1. **`chapters`**
   - `paper_id` *(uuid, required on POST)*
   - `title` *(string, 2–200, required on POST)*
   - `slug` *(string, auto-generated from title if omitted; unique per paper; changing a published chapter's slug saves a 308 redirect!)*
   - `effort_hours` *(number, 0.1–100, default `3`)*
   - `weightage` *(number, 0–100, default `0`)*
   - `sort_order` *(integer, default `0`)*
   - `published` *(boolean, default `false`)*

2. **`notes`** *(reference PDF / external links)*
   - `chapter_id` *(uuid, required on POST)*
   - `title` *(string, 2–200, required on POST)*
   - `source_url` *(valid `http(s)` URL, required on POST)*
   - `author` *(string, max 120, optional)*
   - `sort_order` *(integer, default `0`)*
   - `published` *(boolean, default `false`)*

3. **`study_notes`** *(1 per chapter — `POST` upserts by `chapter_id`)*
   - `chapter_id` *(uuid, required on POST)*
   - `title` *(string, 3–160, required on POST)*
   - `summary` *(string, max 320, optional)*
   - `raw_html` *(string, sanitized server-side into `sanitized_html`; scripts/iframes/handlers stripped, safe SVG/callouts/tables preserved)*
   - `published` *(boolean, default `false`)*

4. **`questions`** *(descriptive Q&A with hidden answers)*
   - `chapter_id` *(uuid, required on POST)*
   - `question_html` *(string, sanitized, required on POST)*
   - `answer_html` *(string, sanitized, required on POST)*
   - `source` *(string, max 120, optional)*
   - `attempt` *(string, max 60, optional)*
   - `sort_order` *(integer, default `0`)*
   - `published` *(boolean, default `false`)*

5. **`quiz_questions`** *(4-option MCQs graded server-side)*
   - `chapter_id` *(uuid, required on POST)*
   - `question_html` *(string, sanitized, required on POST)*
   - `options` *(`[string, string, string, string]` — 4 non-empty strings, required on POST)*
   - `correct_index` *(integer `0`–`3`, required on POST)*
   - `explanation_html` *(string, sanitized, optional)*
   - `difficulty` *(`"easy" | "medium" | "hard"`, default `"medium"`)*
   - `marks` *(integer `1`–`5`, default `1`)*
   - `source` *(string, max 120, optional)*
   - `sort_order` *(integer, default `0`)*
   - `published` *(boolean, default `false`)*

6. **`lectures`** *(YouTube videos with optional start/end clips)*
   - `chapter_id` *(uuid, required on POST)*
   - `title` *(string, 2–200, required on POST)*
   - `youtube_url` *(or `youtube_id` — any YouTube URL or 11-char ID, required on POST)*
   - `faculty` *(string, max 120, optional)*
   - `start_seconds` / `start_time` *(number seconds OR `"HH:MM:SS"` / `"MM:SS"`, optional)*
   - `end_seconds` / `end_time` *(number seconds OR `"HH:MM:SS"` / `"MM:SS"`, optional; must be > start)*
   - `duration_minutes` *(integer, auto-calculated when both start & end are given)*
   - `sort_order` *(integer, default `0`)*
   - `published` *(boolean, default `false`)*

---

## 5. Error Format (Field-Level Validation)
```json
{
  "error": {
    "code": "validation_error",
    "message": "Validation failed.",
    "fields": {
      "options": "Exactly 4 non-empty option strings are required.",
      "correct_index": "Must be an integer from 0 to 3."
    }
  }
}
```
Common status codes: `200`, `201`, `400` (malformed JSON / bad idempotency header), `401` (missing/revoked key), `403` (missing scope), `404` (not found), `409` (duplicate unique / idempotency payload conflict), `422` (field validation), `503` (migration not run yet).

---

## 6. Quick `curl` Examples
```bash
# 1. Read-only analytics summary
curl -H "Authorization: Bearer $CSPATH_API_KEY" \
  "https://www.cspath.in/api/v1/analytics/summary"

# 2. List chapters (slim)
curl -H "Authorization: Bearer $CSPATH_API_KEY" \
  "https://www.cspath.in/api/v1/chapters?search=drafting&page_size=10"

# 3. Create a quiz MCQ with Idempotency-Key
curl -X POST "https://www.cspath.in/api/v1/quiz_questions" \
  -H "Authorization: Bearer $CSPATH_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: drafting-ch1-mcq-001" \
  -d '{
    "chapter_id": "<CHAPTER_UUID>",
    "question_html": "What is a deed?",
    "options": ["Oral promise", "Formal executed document", "Memo", "Notice"],
    "correct_index": 1,
    "difficulty": "easy",
    "marks": 1,
    "published": false
  }'
```
