# CS Path — Admin Guide

This guide covers how admins add, organize, verify, and publish CS syllabus content from `/admin`.

> **Golden rule:** Always **Unpublish** instead of deleting once students start using a course, paper, elective, or exam attempt. Deleting a selected elective or paper is blocked by the database to protect student progress.

---

## 1. Before You Start

1. Sign in at `/login` with your admin email (`komalbro22@gmail.com` or `shrishtimaurya793@gmail.com`).
2. Your role must be `admin` (promoted via `supabase/promote_admins.sql` in Supabase SQL Editor — roles cannot be changed from the website).
3. Open `/admin` to see your **Overview** counts and the **Needs attention** checklist.

---

## 2. Add a Compulsory Paper

1. Go to **Admin → Courses** and click **Open** on the course (e.g. *CS Professional Programme*).
2. Click **+ Add paper or elective option**.
3. Set:
   - **Type:** `Compulsory`
   - **Group:** `Group 1` or `Group 2`
   - **Paper number:** e.g. `1`, `2`, `3`, `5`, or `6`
   - **Generated code preview:** shows `1`, `2`, `3`, `5`, `6` automatically (no `P` prefix).
   - **Official paper title:** copy directly from the official ICSI website.
   - **Publish immediately:** leave **unchecked** until verified and chapters are added.
4. Click **Add paper**.

---

## 3. Add an Elective Slot & Options (`4.1`, `4.2`, `7.1`, `7.2`)

Electives are modelled as a **slot** (e.g. Paper 4 in Group 1, Paper 7 in Group 2) holding multiple **option papers** (`4.1`, `4.2`, ...).

- CS Professional already has slots for **Paper 4 (`Elective 1`, Group 1)** and **Paper 7 (`Elective 2`, Group 2)**.
- To create a slot for another course: open the course → **+ Add elective slot** → pick group, paper number, and label (e.g. `Elective 1`).

To add an elective option:
1. Open the course → **+ Add paper or elective option**.
2. Set **Type** to `Elective option`.
3. Pick the **Elective slot** (this automatically sets the paper's **group** and **paper number** — you cannot mismatch them).
4. Enter the **Option number** (`1`, `2`, `3`...). The preview updates to `4.1`, `4.2`, or `7.1`, `7.2`.
5. Enter the official ICSI title and click **Add paper**.

---

## 4. Add Chapters (Single or Bulk)

1. From the course page, click **Chapters** on any paper or elective option.
2. **Single chapter:** open **+ Add single chapter**, enter title, **effort hours**, and **weightage %**, then submit.
3. **Bulk add:** open **+ Bulk add chapters (paste lines)**, paste **one chapter title per line**, set default effort hours and weightage %, and click **Add all chapters**. You can edit individual hours and weightage afterwards in the table.
4. Use the **↑ / ↓** buttons to reorder chapters.
5. **Effort hours** directly drive each student's daily study target (`remaining effort hours ÷ (days left − revision buffer)`).

---

## 5. Add a YouTube Lecture

1. From the chapters table, click **Content** on a chapter.
2. Under **YouTube lectures**, enter:
   - **Lecture title**
   - **YouTube URL or ID:** paste any `youtube.com/watch?v=...`, `youtu.be/...`, `shorts/...`, or 11-character ID. A live preview appears below the field to verify you pasted the right video.
   - **Faculty / channel:** only embed channels that gave **written permission**.
   - **Duration (min):** optional whole number.
3. Click **Add lecture**. Use **↑ / ↓** to order parts cleanly, or click **Edit lecture** to fix a typo.

---

## 6. Add a Note Link

1. On the same chapter page, scroll to **Note links**.
2. Enter the **Note title**, full **`https://` URL** (link to official ICSI files or properly credited notes — never re-upload paid/leaked classes), and **Author / source**.
3. Click **Add note link**.

---

## 7. Add & Publish Exam Attempts

1. Go to **Admin → Attempts** from the sidebar.
2. Choose the **Course**, enter a **Label** (e.g. `June 2027`), pick the **Exam start date**, and toggle **Published**.
3. Student dashboards calculate **Days left** and **Daily target** using their selected published attempt.

---

## 8. Publish Checklist & Previewing

Students and anonymous visitors can see content **only** when the entire parent chain is published:
`Course (Published)` → `Paper (Published)` → `Chapter (Published)` → `Lecture / Note (Published)`

1. On a course page, click **Preview as student** to double-check exactly what students will see (including published elective options per group).
2. Flip the **Draft / Published** switch on each item when verified against ICSI.
3. Check **Admin → Overview → Needs attention** to catch empty elective slots, papers with zero chapters, unpublished drafts, or courses missing a future exam attempt.
4. If you ever need to pull down a published elective temporarily, **Unpublish** it — students' previous selections remain preserved and they'll see a prompt asking them to choose another option.
