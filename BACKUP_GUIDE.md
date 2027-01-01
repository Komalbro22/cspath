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
