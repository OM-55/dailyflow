# DailyFlow — Supabase Free-Plan Backup, Verification & Safe Migration Runbook

> **Plan Policy:** DailyFlow runs on the **Supabase Free plan**. Zero paid add-ons and **no Docker or Podman** are required. Backups use native PostgreSQL CLI tools (`pg_dump` and `psql`) over Supabase's **Session-Mode Pooler** (port `5432`).

---

## 1. Mandatory Rules for All Future Development (M7+)

1. Preserve all existing user data during development.
2. Use numbered, incremental SQL migrations (`003_...sql`, `004_...sql`) with `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` and `CREATE TABLE IF NOT EXISTS`.
3. Never drop, reset, truncate, or unnecessarily recreate existing tables.
4. Before every significant database migration, create a recoverable backup covering **all users**.
5. Store all backups strictly **outside** GitHub (`C:\Users\omsha\OneDrive\Desktop\Fitness Plan\dailyflow-backups\`) and outside the production database.
6. Verify existing records and RLS policies after every migration.
7. Ask for explicit user approval before any potentially destructive database operation.
8. Never commit database passwords, connection URIs, `.env.local`, or backup dumps to GitHub.
9. Keep the personal account export script (`export-user-backup.mjs`) as an additional recovery option.

---

## 2. Protected User-Data Tables (6)

| # | Table | Ownership Key | Key Relationships |
| :--- | :--- | :--- | :--- |
| 1 | `public.profiles` | `id` (`auth.users.id`) | 1:1 `auth.users` |
| 2 | `public.categories` | `user_id` | Referenced by `scheduled_events.category_id`, `flexible_tasks.category_id` |
| 3 | `public.scheduled_events` | `user_id` | FK -> `categories.id`, self-FK `recurrence_parent_id` |
| 4 | `public.flexible_tasks` | `user_id` | FK -> `categories.id`, self-FK `recurrence_parent_id` |
| 5 | `public.rollover_decisions` | `user_id` | FK -> `flexible_tasks.id` (`ON DELETE CASCADE`) |
| 6 | `public.daily_notes` | `user_id` | Unique `(user_id, date)` |

*(M7.1 adds `public.recurring_task_series`, which is automatically included because `backup-all-users.ps1` exports the entire `public` schema.)*

---

## 3. One-Time Setup: Install PostgreSQL Command-Line Tools Only (Windows, No Server)

You do **not** need the PostgreSQL database server, pgAdmin, Docker, or Podman.

### Option 1 — Portable Binaries ZIP (Recommended, Zero Background Services)

1. Download the official **PostgreSQL 17 Windows x86-64 binaries ZIP** from:
   https://www.enterprisedb.com/download-postgresql-binaries
2. Extract the ZIP so `pg_dump.exe`, `pg_restore.exe`, and `psql.exe` sit inside:
   `C:\Tools\pgsql\bin`
3. Add `C:\Tools\pgsql\bin` to your Windows **User PATH**:
   ```powershell
   $currentPath = [Environment]::GetEnvironmentVariable("Path", "User")
   [Environment]::SetEnvironmentVariable("Path", "$currentPath;C:\Tools\pgsql\bin", "User")
   ```
4. Open a new PowerShell window and verify:
   ```powershell
   pg_dump --version
   psql --version
   ```

### Option 2 — Official Windows Installer (Command Line Tools Only)

1. Run `winget install PostgreSQL.PostgreSQL.17` (or download from https://www.enterprisedb.com/downloads/postgres-postgresql-downloads).
2. In **Select Components**, **uncheck** *PostgreSQL Server*, *pgAdmin 4*, and *Stack Builder* — keep **only** *Command Line Tools* checked.
3. Add `C:\Program Files\PostgreSQL\17\bin` to your User `PATH` and open a new PowerShell window.

---

## 4. Primary Backup Method — Complete All-Users Export via Session-Mode Pooler

1. In **Supabase Dashboard**, click **Connect** (top bar) -> choose **Session pooler** (port `5432`) and copy the URI:
   `postgresql://postgres.<project-ref>:[YOUR-PASSWORD]@aws-0-<region>.pooler.supabase.com:5432/postgres`
   *(Note: Use **Session pooler** on port `5432` — not Transaction pooler on port `6543` — because `pg_dump` requires session-level features.)*
2. Run these 3 commands in PowerShell (password stays in session memory only and is cleared immediately):

```powershell
$env:SUPABASE_DB_URL = "postgresql://postgres.<project-ref>:<YOUR-DB-PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres"
& "C:\Users\omsha\OneDrive\Desktop\Fitness Plan\dailyflow-backups\backup-all-users.ps1"
Remove-Item Env:\SUPABASE_DB_URL
```

### What Gets Created (Outside GitHub)

Saved under `C:\Users\omsha\OneDrive\Desktop\Fitness Plan\dailyflow-backups\full_<YYYY-MM-DD_HHmmss>\`:

- `schema.sql` — Full `public` schema DDL: tables, PK/FK constraints, check constraints, indexes, triggers, functions, and RLS policies.
- `data.sql` — All users' rows across every `public` table as portable `INSERT INTO ... (cols) VALUES (...)` statements.
- `dailyflow.dump` — PostgreSQL custom-format archive restorable via `pg_restore`.
- `backup_report.txt` — File sizes, schema/RLS checks, and exact read-only per-table row counts from `psql`.

---

## 5. Secondary Option — Personal Account Export (No DB Password Needed)

For a quick single-account snapshot under normal RLS:

```powershell
node "C:\Users\omsha\OneDrive\Desktop\Fitness Plan\dailyflow-backups\export-user-backup.mjs"
node "C:\Users\omsha\OneDrive\Desktop\Fitness Plan\dailyflow-backups\verify-backup.mjs" "<generated-backup.json>"
```

---

## 6. Safe Restoration & Post-Migration Verification

### Restoring a Native Backup (`schema.sql` + `data.sql` or `dailyflow.dump`)

> Always test restoration on a disposable/staging database before touching production.

```powershell
$env:PGSSLMODE = "require"

# Option 1: Plain SQL restore (schema then data)
psql "$env:TARGET_DB_URL" -v ON_ERROR_STOP=1 -f "<backup-dir>\schema.sql"
psql "$env:TARGET_DB_URL" -v ON_ERROR_STOP=1 -f "<backup-dir>\data.sql"

# Option 2: PostgreSQL custom-format restore
pg_restore --no-owner --no-privileges --dbname="$env:TARGET_DB_URL" "<backup-dir>\dailyflow.dump"
```

### Post-Migration Verification Checklist (Run After Every M7+ Migration)

1. Confirm row counts across `profiles`, `categories`, `scheduled_events`, `flexible_tasks`, `rollover_decisions`, and `daily_notes` did not decrease.
2. Confirm `rowsecurity = true` on all existing and newly created user-owned tables.
3. Confirm existing activities, notes, categories, completion states, and rollover history load cleanly in DailyFlow.
