# Database Backup Guide (CS Path)

Because Supabase's Free plan does not include automated daily/PITR backups, this repo includes:
1. A **weekly GitHub Actions backup** (`.github/workflows/supabase-backup.yml`) — runs every Sunday at 02:00 UTC (07:30 IST) and keeps each downloadable backup artifact for **90 days**.
2. A **manual on-demand PowerShell script** (`scripts/backup-db.ps1`) if you want a copy straight on your PC.

> **Important:** The backup dumps the `public` and `private` schemas (courses, papers, chapters, notes, questions, formats, lectures, profiles, progress, submissions metadata, reports, admin logs). Uploaded PDF files in Supabase Storage (`submission-files`) are **not** inside `pg_dump` — back up important PDFs separately from Supabase Storage if needed.

---

## 1. One-time setup (GitHub Actions automatic backup)

1. Open your **CS Path** Supabase project (`sfmmyuzmxzwszkglwlkp`) → click **Connect** → copy the **Session pooler** URI (IPv4-compatible, port `5432`, NOT the IPv6-only direct host):
   ```text
   postgresql://postgres.sfmmyuzmxzwszkglwlkp:<YOUR-DB-PASSWORD>@aws-0-eu-west-1.pooler.supabase.com:5432/postgres
   ```
2. Open your GitHub repo (`Komalbro22/cspath`) → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
3. Name: **`SUPABASE_DB_URL`**
4. Value: paste the Session pooler URI (with your real database password) → click **Add secret**.

---

## 2. How to run a backup right now & download a copy

1. Go to GitHub → **`Komalbro22/cspath`** → **Actions** tab.
2. Click **Supabase Database Backup** in the left sidebar.
3. Click **Run workflow** → **Run workflow** (or open any past Sunday scheduled run).
4. Wait ~1 minute until the run turns green ✅.
5. Scroll to the **Artifacts** section at the bottom of the run page and click **`cspath-db-backup-<run-id>`** to download a `.zip` containing `cspath_db_YYYYMMDD_HHMMSS.sql.gz`.
6. Extract `.zip` → extract `.sql.gz` (using 7-Zip or `gunzip`) to get the plain `.sql` file.

---

## 3. How to take a backup locally on Windows

```powershell
$env:SUPABASE_DB_URL = "postgresql://postgres.sfmmyuzmxzwszkglwlkp:<PASSWORD>@aws-0-eu-west-1.pooler.supabase.com:5432/postgres"
.\scripts\backup-db.ps1
Remove-Item Env:\SUPABASE_DB_URL
```

Files are saved inside `./backups/` (gitignored — never committed).

---

## 4. How to restore a backup (only into a fresh/staging DB first!)

```bash
gunzip cspath_db_YYYYMMDD_HHMMSS.sql.gz
psql "$TARGET_DB_URL" -f cspath_db_YYYYMMDD_HHMMSS.sql
```

Test restoring to a scratch/free Supabase project before ever restoring over production.

---

## 5. Backing up Supabase Storage PDFs (`submission-files`)

**Important:** `pg_dump` only backs up database tables/metadata — it does **not** include the actual PDF files stored in Supabase Storage (`submission-files`).

### Option A — Automated weekly GitHub Actions backup (included)
Workflow: `.github/workflows/supabase-storage-backup.yml` (runs Sundays at 02:30 UTC / 08:00 IST; safely skips until secrets are set so it won't cause noisy failures).

To enable it:
1. Go to **GitHub → `Komalbro22/cspath` → Settings → Secrets and variables → Actions**.
2. Add two secrets:
   - `NEXT_PUBLIC_SUPABASE_URL` → `https://sfmmyuzmxzwszkglwlkp.supabase.co`
   - `SUPABASE_SECRET_KEY` → your Supabase secret key *(never commit or paste in chat)*
3. Trigger manually once from **Actions → Supabase Storage PDF Backup → Run workflow**.
4. Download the `cspath-storage-backup-<run-id>` `.tar.gz` artifact (kept **90 days**).

### Option B — Manual backup on Windows (zero GitHub secrets needed)
```powershell
$env:NEXT_PUBLIC_SUPABASE_URL = "https://sfmmyuzmxzwszkglwlkp.supabase.co"
$env:SUPABASE_SECRET_KEY = "<your-secret-key>"
node scripts/backup-storage.mjs
Remove-Item Env:\SUPABASE_SECRET_KEY
```
Files are saved inside `./backups/storage/submission-files/` (gitignored — never committed).

### Note on scale & cost
- While total Storage stays well under **1 GB** (Supabase Free plan limit; `/admin` warns at 800 MB), GitHub Actions artifacts work nicely for free.
- Once PDFs exceed ~250–300 MB, consider syncing `./backups/storage/` to a local drive or **Cloudflare R2** (10 GB/month free, zero egress fees) using `rclone` or `scripts/backup-storage.mjs` instead of storing large tarballs in GitHub artifacts.
