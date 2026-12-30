# CS Student Study App: Full Plan

Draft for Komal and co-builder · 30 December 2026

## The idea

One place where a CS student opens the app and instantly knows three things: what to study today, how much is left, and whether they are on track for the exam. Videos and notes are available elsewhere. The planning and tracking is what will bring students back, so build that best.

This plan assumes a mobile-first web app that can be installed on the phone (PWA). It can serve as the web version of the CS Path idea.

## Student features

**Core**

- Onboarding: level (CSEET, Executive, Professional), group, electives, exam attempt, daily study hours.
- Dashboard: days left, syllabus done and remaining, today’s tasks, streak.
- Subject → chapter → lectures, notes, questions, past-year questions.
- Chapter status: not started, learning, done, revised once, revised twice.
- Video resume from where the student stopped.

**What makes it different**

- **Smart daily target:** (hours of study left) ÷ (days left minus revision days). If it exceeds the student’s available hours, say so early and suggest what to prioritise.
- **Backlog recovery:** missed days are spread over the coming week instead of piling up on tomorrow.
- **Spaced revision:** a finished chapter returns after 1, 7 and 21 days.
- **Confidence map:** green, amber and red chapters from question results and self-rating.
- **Mistake notebook:** every wrong answer is saved for re-practice.
- **Amendment alerts:** chapters show related CorpLawUpdates articles, tagged by section. Check which amendments apply to that attempt before showing them as exam-relevant.
- **Answer-writing practice:** timer, model answer and a self-check list, since CS papers are largely descriptive.

**Later:** study groups, friend leaderboard, mock test series, AI doubt help limited to your own notes, reminders.

## Progress logic

Weight progress by chapter effort, not chapter count. A 10-hour chapter should move the bar more than a 1-hour one.

- Completion % = effort hours of completed chapters ÷ total effort hours
- A chapter counts as done when lectures are watched (say 90%) and the chapter quiz is attempted, with a manual “mark done” for students who studied elsewhere
- Show two bars: first reading and revision

## Admin panel

- Create and order course → group → paper → chapter.
- Per chapter: lectures, notes, questions, effort hours, weightage.
- Bulk upload questions by CSV.
- Set exam dates for each attempt.
- Draft and publish, so half-filled chapters stay hidden.
- Roles: admin and content editor.
- Reports: active students, drop-off chapters, reported errors.

## Starting subject list

CS Professional (2022 syllabus) core papers. Verify names and electives on the ICSI site before entering them.

| Group | Paper |
| --- | --- |
| 1 | Environmental, Social and Governance (ESG): Principles and Practice |
| 1 | Drafting, Pleadings and Appearances |
| 1 | Compliance Management, Audit and Due Diligence |
| 1 | Elective 1 |
| 2 | Strategic Management and Corporate Finance |
| 2 | Corporate Restructuring, Valuation and Insolvency |
| 2 | Elective 2 |

## Content and legal rules

This is the biggest risk, more than the code.

- **Lectures:** embed only videos the faculty or channel owner has allowed. Get that in writing. Never re-upload paid or Telegram-leaked classes.
- **ICSI material:** link to the official files rather than re-hosting them, unless ICSI permits it.
- **Notes:** write your own or take them from contributors who confirm ownership. Show their name.
- **Questions:** mark the source and attempt, and give a “report error” button.
- **Student data:** collect little, publish a privacy policy, and check the DPDP rules, especially as CSEET students may be under 18.

## Tech stack

| Part | Choice |
| --- | --- |
| Frontend and admin | Next.js, Tailwind |
| Database and login | Supabase with row-level security |
| Video | YouTube embeds with the player API for progress |
| Files | Cloudflare R2 for your own PDFs |
| Hosting | Cloudflare |
| Email | Brevo |

Main tables: courses, papers, chapters, lectures, notes, questions, attempts, profiles, chapter\_progress, lecture\_progress, quiz\_results.

Keep it a separate repo and database from CorpLawUpdates, and connect the two only through article links or a small API.

## Build phases

Timings assume part-time work by two people and are rough.

| Phase | Scope | Time |
| --- | --- | --- |
| 1 | Login, admin panel, subjects and chapters, lectures, notes | 3 weeks |
| 2 | Progress bars, exam countdown, daily target | 2 weeks |
| 3 | Question practice, mistake notebook, revision schedule | 3 weeks |
| 4 | Beta with 20–30 students, fix, then public launch | 2 weeks |

Launch with **one group fully filled**, not every subject half empty. For students sitting the June 2027 exams, an early useful version matters more than a complete one.

## Split of work

- **Person A:** code, database, deployment.
- **Person B:** content, faculty permissions, question entry, student feedback.

Agree in writing on ownership, revenue share, costs, and what happens if one of you leaves.

## Money, later

Keep tracking and basic content free. Possible paid items are mock tests with evaluation and premium notes by contributors. Check ICSI conduct rules if either of you becomes a practising member.

## Success check

- Do students return three or more days a week?
- Do they complete chapters, or only download notes?
- How many are still active after one month?

## Next steps

1. Decide the name and who does what.
2. Pick the first group and list its chapters with effort hours.
3. Ask two or three faculty for embed permission.
4. Sketch four screens: dashboard, subject, chapter, admin.
5. Build Phase 1.

## Version 1: site structure

Version 1 has two roles only: **student** and **admin** (you two). Students can submit notes and video links, and an admin approves them. This replaces the content editor role mentioned above.

### Public pages

| Route | What it shows |
| --- | --- |
| / | What the app does, levels, sign-up button |
| /courses | CSEET, Executive, Professional |
| /courses/\[course\] | Groups and papers |
| /login | Google or email sign-in |
| /about, /privacy, /terms, /copyright | Policies and the takedown request form |

### Student pages

| Route | What it shows |
| --- | --- |
| /onboarding | Level, papers, attempt, daily hours |
| /dashboard | Days left, progress, today’s tasks, revisions due, streak |
| /subjects | Selected papers with progress bars |
| /subjects/\[paper\] | Chapters with status and confidence colour |
| /chapters/\[id\] | Tabs: Lectures, Notes, Questions, Community |
| /chapters/\[id\]/quiz | Practice and result |
| /revision | Due and upcoming revisions |
| /mistakes | Wrong answers to retry |
| /contribute | Submit a note or video link, see its status |
| /report | Weekly report |
| /tools/pass-calculator | Marks needed |
| /settings | Attempt, hours, papers, delete account |

### Admin pages

| Route | What it does |
| --- | --- |
| /admin | Counts: students, pending submissions, reports |
| /admin/content | Courses, papers, chapters: add, reorder, publish |
| /admin/chapters/\[id\] | Lectures, notes, questions, effort hours |
| /admin/questions/import | CSV upload |
| /admin/submissions | Approve or reject with a reason |
| /admin/reports | Errors and copyright complaints |
| /admin/attempts | Exam dates |

## Database

| Table | Key columns |
| --- | --- |
| profiles | id, name, role, course\_id, attempt\_id, daily\_hours |
| courses, papers, chapters | parent id, title, order, published; chapters also effort\_hours, weightage |
| attempts | course\_id, exam\_start\_date |
| student\_papers | user\_id, paper\_id |
| lectures | chapter\_id, youtube\_id, faculty, duration |
| notes | chapter\_id, title, source\_url, file\_path, author |
| questions | chapter\_id, type, text, options, answer, explanation, source |
| lecture\_progress | user\_id, lecture\_id, watched\_seconds, last\_position |
| chapter\_progress | user\_id, chapter\_id, status, done\_on, revision\_stage, next\_revision\_on, self\_rating |
| quiz\_attempts, quiz\_answers | user\_id, chapter\_id, score, question\_id, correct |
| study\_log | user\_id, date, minutes |
| submissions | user\_id, chapter\_id, type, url or file\_path, status, reason |
| reports | user\_id, item\_type, item\_id, kind, status |

## Logic

### Onboarding

1. Student picks course, then papers or a group.
2. Picks an exam attempt and daily study hours.
3. App creates the plan and opens the dashboard.

### Video progress

- Save position every 15 seconds and on pause.
- Count only parts actually played, so skipping to the end does not count.
- A lecture is complete at 90%.
- If a chapter has several faculty, completing one full set is enough.

### Chapter status

| From | To | When |
| --- | --- | --- |
| Not started | Learning | Any lecture, note or quiz is opened |
| Learning | Done | Lectures complete and quiz attempted, or manual mark |
| Done | Revised once | First revision completed |
| Revised once | Revised twice | Second revision completed |

With no lectures, the quiz alone completes it. With no questions, the lectures alone do.

### Progress and daily target

- Progress = effort hours of done chapters ÷ effort hours of all published chapters in selected papers.
- Revision buffer = the smaller of 30 days and 25% of days left.
- Daily target = remaining effort hours ÷ (days left − buffer).
- Example: 420 hours left, 150 days, 30-day buffer gives 3.5 hours a day.
- Recalculate every day, so missed work spreads across the remaining days.
- If the target is above the student’s daily hours, warn and put high-weightage chapters first.
- If no days remain outside the buffer, switch to revision mode. After the exam date, ask for a new attempt.

### Today’s tasks

1. Revisions due.
2. The chapter already in progress.
3. The next chapter by weightage and order.

Stop adding tasks when the daily hours are filled.

### Revision and confidence

- After Done, schedule revisions at 1 day, then 7 days after the first, then 21 days after the second.
- A quiz score below 50% is red, 50 to 74% amber, 75% or more green.
- A red chapter comes back the next day.
- A wrong answer enters the mistake notebook and leaves after two correct retries.

### Streak and weekly report

- A day counts with 20 minutes of study or one quiz, using India time.
- The report shows hours, chapters done, weak chapters and next week’s target.

### Student submissions

1. Student chooses a chapter, then uploads a PDF (10 MB limit) or pastes a link.
2. Declares it is their own work or gives the original source.
3. Status is **pending**; the file stays private.
4. Admin checks source, accuracy and duplicates.
5. **Approved** items appear in the Community tab with the student’s name. **Rejected** items show a reason.
6. A copyright complaint hides the item at once while you check it.

Limit each student to five pending items.

### Pass calculator

- Pass needs at least 40 in each paper and 50% aggregate in the group.
- Marks needed in the last paper = the larger of 40 and (50 × number of papers − marks in the others).
- Example: 45 and 48 in two of three papers means 57 in the third.

## Security rules

- Row-level security: students read and write only their own progress.
- Only admins can publish content or change roles. Check this on the server, not just by hiding buttons.
- Never send quiz answers to the browser before the student submits.
- Accept only PDF uploads and allowed video links.

## Build order

1. Database, login and roles.
2. Admin content pages.
3. Subject and chapter pages.
4. Progress, dashboard and daily target.
5. Quiz, revision and mistakes.
6. Submissions and approval.
7. Weekly report and pass calculator, then beta.
