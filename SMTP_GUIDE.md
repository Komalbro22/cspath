# Custom SMTP Setup Guide (CS Path)

Supabase's built-in email sender is heavily rate-limited (~2–4 emails/hour on free projects) and is meant only for development. To make **password resets**, **signup confirmations**, and **future opt-in daily revision digests** reliable (and land in Inbox instead of Spam), connect a free custom SMTP provider on your domain **`cspath.in`**.

---

## 1. Recommended Free Options (No Card Required)

| Provider | Free Allowance | Best For | SMTP Host | Port |
| :--- | :--- | :--- | :--- | :--- |
| **Resend** *(Recommended)* | **3,000 emails/month** (100/day) | Simplest setup, cleanest deliverability, best for transactional auth emails + future digests | `smtp.resend.com` | `465` (SSL) or `587` (STARTTLS) |
| **Brevo** | **300 emails/day** (unlimited contacts) | Best if you ever cross 100 emails/day without paying | `smtp-relay.brevo.com` | `587` |

**Recommendation:** Start with **Resend Free** — at early growth (under 100 emails/day), Resend is faster to verify, has clean API/SMTP keys, and works smoothly with both Supabase Auth and Vercel serverless routes later. Switch to Brevo only if daily volume exceeds 100/day.

---

## 2. Domain Verification Steps (`cspath.in`)

### With Resend
1. Create a free account at `https://resend.com`.
2. Go to **Domains → Add Domain** → enter **`cspath.in`** (or a dedicated subdomain like **`mail.cspath.in`** — recommended so auth mail reputation stays isolated).
3. Add the exact DNS records Resend shows (`MX`, `TXT` SPF, and `TXT` DKIM) inside your domain DNS provider (Cloudflare / GoDaddy / Namecheap).
4. Add a simple DMARC record if you don't already have one:
   - Type: `TXT`
   - Name: `_dmarc` (or `_dmarc.mail`)
   - Value: `v=DMARC1; p=none; rua=mailto:contact@cspath.in`
5. Wait until Resend shows **Verified** (usually 2–15 minutes).
6. Go to **API Keys → Create API Key** (permission: **Sending access** only, scoped to `cspath.in`). Copy it immediately (never paste it in chat or commit it to Git).

---

## 3. Supabase Auth Settings to Change

Open **Supabase Dashboard → Project `sfmmyuzmxzwszkglwlkp` → Authentication → Sign In / Emails → SMTP Settings**:

1. Toggle **Enable Custom SMTP** ON.
2. Fill in:
   - **Sender email:** `noreply@cspath.in` *(or `noreply@mail.cspath.in` if using the subdomain)*
   - **Sender name:** `CS Path`
   - **Host:** `smtp.resend.com`
   - **Port number:** `465` *(or `587`)*
   - **Username:** `resend` *(literal word `resend`)*
   - **Password:** your Resend API key (`re_...`)
   - **Minimum interval per user:** `60` seconds *(prevents accidental spam/abuse)*
3. Click **Save**.

### Quick Verification Checklist (also check these in Supabase Auth)
- **Authentication → URL Configuration:**
  - Site URL: `https://www.cspath.in`
  - Redirect URLs include:
    - `https://www.cspath.in/auth/callback`
    - `https://www.cspath.in/reset-password`
    - `http://localhost:3000/auth/callback`
    - `http://localhost:3000/reset-password`
- **Test it live:**
  1. Visit `https://www.cspath.in/forgot-password`.
  2. Request a reset email for your own inbox.
  3. Confirm it arrives from `CS Path <noreply@cspath.in>` in the **Inbox** (not Spam) and the reset link works cleanly.
- **Email Templates (optional polish):**
  - **Authentication → Email Templates**: verify **Confirm signup** and **Reset password** have concise copy and mention `CS Path — Independent student project`.

---

## 4. Next Step for Daily Revision Email Digest (after SMTP is live)

Once custom SMTP is verified live, we can enable the optional daily revision digest in a small follow-up PR with:
- A `revision_email_opt_in` boolean column on `public.profiles` (default `false` — opt-in / easy opt-out in Settings).
- A strict **max 1 email/day** guard (`last_revision_email_sent_on date`) so students never get spammed.
- Sending only to users who have `due_count > 0` (due today or overdue in IST).
