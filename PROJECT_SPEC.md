# DailyFlow — Project Specification & Architecture

> **Status:** Milestone 7.1 — Recurring Flexible Tasks, Custom Categories & Rollover Fix (Ready for DB Migration & Testing)  
> **Product Type:** Flexible, date-based daily planning calendar (Desktop-first, mobile-responsive, installable PWA)

---

## 1. Product Philosophy & Requirements Analysis

DailyFlow is **not** a traditional 24-hour vertical timeline calendar. Users organize activities by date without being forced to place every task into an artificial hourly slot.

### Core Activity Model

| Concept | Definition | Scheduling Rules | Unfinished Behavior |
| :--- | :--- | :--- | :--- |
| **Scheduled Event** | Fixed-time commitment (e.g., *College 09:00–17:00*). | Requires `date`, `startTime`, and `endTime`. Rendered **first** in each day column, sorted chronologically. | **Never** moves automatically. Stays on its scheduled date. |
| **Flexible Task** | Date-bound work without a fixed start time (e.g., *Study Python · 1h*). | Requires `date` and `title`. Optional `estimatedMinutes` duration and `completed` state. Rendered **below** scheduled events with no artificial time grid. | Reviewed **manually** by the user and moved to another date on demand. |

### Interface Requirements

1. **Desktop-first layout** with graceful responsive adaptation for mobile viewports.
2. **Sidebar** containing a compact monthly mini-calendar for rapid date jumping.
3. **Multi-day board** showing **5 days by default**, switchable between **3, 5, and 7 days**.
4. **Day columns**: Each date gets a dedicated column displaying scheduled events first (with start/end times) and flexible tasks underneath.
5. **Current date highlight**: Distinct, calm visual emphasis on today's column and date badge.
6. **Date navigation**: Previous/next range navigation plus a quick **Today** button.
7. **Drag and drop** (`@dnd-kit`): Reorder flexible tasks within a day or move them across day columns.

### Design Direction

- Clean, calm, high-craft productivity interface (no 24-hour grid lines).
- Clear typography with tabular numerals (`font-variant-numeric: tabular-nums`) for aligned times and dates.
- Generous spacing, subtle 1px borders, soft rounded cards, muted surfaces.
- Distinct yet understated category colors (Work, Study, Health, Personal, Errands).
- Semantic CSS custom properties designed from day one for both **Light** and **Dark** themes.

---

## 2. Application Architecture

DailyFlow uses a **feature-oriented frontend architecture** backed by a thin **repository abstraction layer**. UI components never call Supabase directly—they consume typed hooks and repository interfaces.

```text
┌──────────────────────────────────────────────────────────┐
│                     React UI Layer                       │
│  AppShell · Sidebar (Month) · DayColumns · ActivityCard  │
└───────────────────────────┬──────────────────────────────┘
                            │ Typed hooks & view state
┌───────────────────────────▼──────────────────────────────┐
│                  Domain & State Layer                    │
│  Calendar range math (date-fns) · Optimistic UI updates  │
└───────────────────────────┬──────────────────────────────┘
                            │ ActivityRepository interface
┌───────────────────────────▼──────────────────────────────┐
│                 Data Adapter Layer                       │
│  Phase 1–4: LocalStorage / In-Memory Repository          │
│  Phase 5+:  SupabaseActivityRepository (Postgres + RLS)  │
└──────────────────────────────────────────────────────────┘
```

### Core Data Contracts (`src/types/activity.ts`)

- `Activity` is a discriminated union of `ScheduledEvent | FlexibleTask` keyed on `kind: 'scheduled' | 'flexible'`.
- All dates are stored as ISO calendar date strings (`YYYY-MM-DD`) to prevent timezone drift across day columns.
- Scheduled event times use `HH:mm` 24-hour strings for deterministic sorting and locale-flexible formatting.

### Future Supabase Readiness

- `src/services/activityRepository.ts` defines async CRUD + `moveFlexibleTask` methods returning Promises, matching Supabase's async client ergonomics.
- Planned Supabase Postgres tables:
  - `categories` (`id`, `user_id`, `name`, `color_token`, `created_at`)
  - `activities` (`id`, `user_id`, `kind`, `title`, `date`, `start_time`, `end_time`, `estimated_minutes`, `completed`, `position`, `category_id`, `notes`, `created_at`, `updated_at`)
  - Row Level Security (RLS) scoped to `auth.uid() = user_id`.
- `src/lib/env.ts` centralizes typed `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` access.

---

## 3. Folder Structure

```text
dailyflow/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── PROJECT_SPEC.md
└── src/
    ├── main.tsx                    # App entry point
    ├── App.tsx                     # Full-width responsive calendar shell
    ├── index.css                   # Tailwind v4 import & base rules
    ├── styles/
    │   └── tokens.css              # Semantic design tokens (refined light + dark)
    ├── types/
    │   ├── activity.ts             # ScheduledEvent, FlexibleTask, Activity union
    │   └── calendar.ts             # DayRange (3|5|7), CalendarState types
    ├── lib/
    │   ├── cn.ts                   # clsx + tailwind-merge helper
    │   ├── categories.ts           # Category metadata & color token mapping
    │   └── env.ts                  # Typed environment config (Supabase-ready)
    ├── services/
    │   └── activityRepository.ts   # Repository interface for local/Supabase adapters
    ├── components/
    │   └── ui/                     # Reusable design system primitives
    │       ├── Badge.tsx
    │       ├── Button.tsx
    │       ├── Card.tsx
    │       ├── SegmentedControl.tsx
    │       └── ActivityCardPreview.tsx
    └── features/                   # Feature modules
        ├── calendar/               # dateUtils, useCalendarState, CalendarHeader, CalendarGrid, DayColumn
        ├── sidebar/                # MiniCalendar, Sidebar, MobileCalendarSheet
        └── activities/             # Event/task modals, review drawer, DnD items (M3–M4)
```

---

## 4. Key Dependencies

### Installed in Milestone 1

| Package | Purpose |
| :--- | :--- |
| `react`, `react-dom` | Core UI runtime (React 19) |
| `typescript` | Strict static typing |
| `vite`, `@vitejs/plugin-react` | Fast dev server and production bundler |
| `tailwindcss`, `@tailwindcss/vite` | Utility-first CSS engine bound to semantic tokens |
| `date-fns` | Pure, tree-shakeable date calculations |
| `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` | Accessible drag-and-drop for flexible tasks |
| `lucide-react` | Crisp, consistent line icons |
| `clsx`, `tailwind-merge` | Safe conditional Tailwind class composition |

### Planned for Later Milestones

| Package | Milestone | Purpose |
| :--- | :--- | :--- |
| `@supabase/supabase-js` | M5 | Authentication & Postgres sync |
| `vite-plugin-pwa` | M6 | Offline caching, manifest, installable PWA |

---

## 5. Implementation Roadmap

| Milestone | Scope | Key Deliverables |
| :--- | :--- | :--- |
| **M1 — Foundation & Design System** *(Revised & Complete)* | Project setup, architecture, tokens, base UI kit | Vite/TS/Tailwind v4 setup, `PROJECT_SPEC.md`, refined warm light mode + preserved dark mode tokens, full-width responsive shell, `Button`, `Badge`, `Card`, `SegmentedControl`, activity card anatomy, typed data contracts & repository interface. |
| **M2 — Calendar Shell & Navigation** *(Approved + Navigation Enhanced)* | Core layout and date engine | Full-width desktop shell with distinct sidebar mini-calendar, dynamic 3/5/7-day multi-column grid (5-day default), current date highlight, four-button header navigation (`<<`, `<`, `Today`, `>`, `>>`), cross-month/year/leap-year transitions, dedicated mobile layout with compact date strip, vertical day stack, and monthly calendar sheet. |
| **M3 — Activities & Manual Review** *(Approved)* | Local CRUD and manual rollover workflow | Scheduled Events & Flexible Tasks with distinct behavior, universal Add/Edit/Delete modal with validation & delete confirmation, 6 categories (`Study`, `Work`, `Health`, `Personal`, `Errands`, `Other`), priorities (`Low`, `Medium`, `High`), separate completion stats, activity notes & daily notes, manual unfinished-task rollover review (`Move to Tomorrow`, `Custom Date`, `Keep on Original Date`, `Discard`), LocalStorage repository adapter behind `ActivityRepository`. |
| **M4 — Drag & Drop** *(Approved)* | Tactile flexible-task reordering & rescheduling | `@dnd-kit` drag-and-drop for flexible tasks across day columns and within the same day in 3/5/7-day views, atomic contiguous re-indexing via `dndLogic` + `ActivityRepository` + LocalStorage, lifted `DragOverlay` & drop-zone highlights, touch-friendly `TouchSensor` + `touch-none` grip handle, keyboard accessibility (`KeyboardSensor` + ARIA announcements), scheduled events remain non-draggable. |
| **M5 — Supabase Integration** *(Approved)* | Cloud persistence, Auth, RLS, Realtime & Migration | Relational SQL schema (`supabase/migrations/001_initial_schema.sql`, `002_grant_authenticated_permissions.sql`) with strict RLS across all 6 tables, email/password Auth, `SupabaseActivityRepository` (preserving `LocalStorageActivityRepository` fallback), idempotent verified LocalStorage-to-Supabase migration, Supabase Realtime + reconnect sync, offline/error recovery UI. |
| **M6 — Public Site, Keyboard Nav, Theme Persistence & PWA** *(Approved)* | Public homepage, dedicated auth routes, desktop shortcuts, theme sync & installable PWA | Public landing page at `/` with live calendar preview, dedicated `/login`, `/signup`, `/forgot-password` pages & protected `/app` route, desktop keyboard navigation (`←`/`→`, `Shift + ←`/`→`), anti-flash persisted Light/Dark/System themes synced to Supabase profiles, installable `vite-plugin-pwa` manifest + custom 192/512 PNG icons + safe SW update prompt + NetworkOnly Supabase security policy, Vercel SPA rewrites (`vercel.json`). |
| **M7.1 — Recurring Flexible Tasks, Custom Categories & Rollover Fix** *(Current)* | Optional flexible-task recurrence, dynamic custom categories + Entertainment, Move to Today rollover | Incremental migration `003_m7_1_recurrence_categories_rollover.sql`, `recurring_task_series` table + DB unique `(user_id, recurrence_series_id, recurrence_occurrence_date)` duplicate guard, optional 7-day custom weekday selector, per-occurrence & series editing/skipping/stopping, 7th default category (`Entertainment`), user-created custom categories with `/app/settings` management & safe activity reassignment on delete, manual rollover fixed from `Move to Tomorrow` to `Move to Today` (actual current local date). |

---

## 6. M1 Revisions & M2 Implementation Log

### M1 Revisions Applied
- **Refined Light Mode (`src/styles/tokens.css`)**: Upgraded canvas to warm stone (`#EFECE6`), distinct sidebar surface (`#F6F4EF`), pure white elevated surfaces (`#FFFFFF`), muted column bodies (`#FAF9F6`), crisper borders (`#DDD8CE` / `#C4BEB1`), layered elevation shadows, more noticeable yet tasteful category tints, and prominent active/hover button & segmented-control states. Dark mode tokens preserved unchanged apart from adding matching `--df-bg-sidebar` and `--df-bg-surface-muted` layers.
- **Full-Width Viewport Utilization**: Removed restrictive `max-w-6xl` wrapper; desktop uses full viewport width (`sidebar + flex-1 main grid`) and mobile utilizes full screen width with zero horizontal scrolling (`overflow-x-clip`).
- **Synchronized 3/5/7-Day Selector**: Connected `SegmentedControl` to shared `useCalendarState` so selecting 3, 5, or 7 days dynamically changes the actual column count, navigation step size, and mobile date strip while preserving the starting date.

### M2 Implementation Details
- **Shared Date Engine (`src/features/calendar/dateUtils.ts`, `useCalendarState.ts`)**: Pure `date-fns` calculations anchored to the real current date (`startOfDay(new Date())`).
- **Four-Button Header Navigation Rules (`CalendarHeader.tsx`, `useCalendarState.ts`)**:
  - `ChevronsLeft` (`<<`): Jump backward by the full selected calendar window (`3`, `5`, or `7` days).
  - `ChevronLeft` (`<`): Shift starting date backward by exactly `1` day.
  - `Today`: Return immediately to the actual current date.
  - `ChevronRight` (`>`): Shift starting date forward by exactly `1` day.
  - `ChevronsRight` (`>>`): Jump forward by the full selected calendar window (`3`, `5`, or `7` days).
  - Switching between `3`, `5`, and `7` days preserves the current starting date; month/year/leap-year transitions are handled via `date-fns`; sidebar mini-calendar navigation remains independent.
- **Desktop Layout (`Sidebar.tsx`, `MiniCalendar.tsx`, `CalendarHeader.tsx`, `CalendarGrid.tsx`, `DayColumn.tsx`)**: Left sidebar with mini monthly calendar, visible-range highlight band, active window summary, and category legend; main workspace with sticky header and dynamic `grid-cols-3 | grid-cols-5 | grid-cols-7` day board showing Scheduled Events first and Flexible Tasks below.
- **Mobile Layout (`CalendarHeader.tsx`, `MobileCalendarSheet.tsx`, `CalendarGrid.tsx`)**: Compact header with Month modal sheet trigger, 4-button + Today controls, 3/5/7-day switcher, quick-jump date strip, and full-width vertically stacked day cards.

---

## 7. M3 Activity Management & Rollover Architecture

- **Activity Model (`src/types/activity.ts`)**:
  - `ScheduledEvent`: fixed `startTime` + `endTime`, single card regardless of duration, optional `location`, `description`, `reminderMinutes`, and `completed` status tracked separately from flexible task statistics. Never rolls over.
  - `FlexibleTask`: date-bound without a fixed start time, optional `estimatedMinutes` effort duration, `priority` (`low | medium | high`), optional `description`, `notes`, `reminderTime`, `completed`, `status` (`active | discarded`), `originalDate`, and `rolloverHistory`.
  - 6 Categories (`study`, `work`, `health`, `personal`, `errands`, `other`) with consistent light & dark semantic tokens.
  - `DailyNote`: per-date notes accessible via each column header without crowding daily columns.
- **Manual Rollover Engine (`src/features/activities/rolloverLogic.ts`, `RolloverReviewModal.tsx`)**:
  - Eligible items are strictly incomplete, active flexible tasks with `date < today` and no blocking recorded decision (`keep_original` for that date, `discard`, or already reviewed today).
  - Decisions (`move_tomorrow`, `move_custom`, `keep_original`, `discard`) update the existing task record in place (zero duplication), preserve `originalDate` + `rolloverHistory`, and persist across browser reloads.
- **Repository Layer (`src/services/activityRepository.ts`, `localStorageActivityRepository.ts`, `services/index.ts`)**:
  - UI components consume `useActivities` -> `ActivityRepository` interface, keeping `LocalStorageActivityRepository` completely isolated so M5 can swap in `SupabaseActivityRepository` without rewriting components.


---

## 8. M4 Drag and Drop Architecture

- **Scope & Guardrails**:
  - Exclusively **Flexible Tasks** (`SortableFlexibleTask`) are draggable/sortable. **Scheduled Events** are rendered outside the droppable/sortable tree and cannot be dragged or reordered.
  - Moving a flexible task updates its `date` and re-indexes contiguous `position` values (`0..n-1`) atomically on source and destination dates via pure `reorderFlexibleTasks` (`src/features/activities/dndLogic.ts`) -> `ActivityRepository.moveFlexibleTask` -> `LocalStorageActivityRepository`.
  - Preserves all task metadata (`title`, `estimatedMinutes`, `category`, `priority`, `description`, `notes`, `reminderTime`, `completed`, `originalDate`, `rolloverHistory`) with zero duplication.
- **Sensors & Accessibility (`CalendarGrid.tsx`, `SortableFlexibleTask.tsx`)**:
  - `MouseSensor` (`distance: 6`): smooth mouse drag from anywhere on a flexible task card while preserving normal click-to-edit and checkbox toggling.
  - `TouchSensor` (`delay: 180, tolerance: 8`) + `touch-none` drag handle: preserves smooth mobile vertical scrolling while offering touch-friendly drag interactions.
  - `KeyboardSensor` (`sortableKeyboardCoordinates`) + custom `DndContext` ARIA `announcements`: focus any task's grip handle, press `Space`, move with Arrow keys within a day or across day columns, press `Space` to drop or `Escape` to cancel.
- **Visual Feedback (`DayColumn.tsx`, `CalendarGrid.tsx`)**:
  - Elevated `DragOverlay` card, dashed source slot placeholder, active drop-column highlight ring, and `"Drop task here"` cue on empty days across 3-, 5-, and 7-day views.


---

## 9. M5 Supabase Cloud Persistence Architecture

- **Environment Setup**:
  - `.env.example` documents `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (publishable/anon key only — never service-role keys).
  - `.env.local` (gitignored) configures active local development credentials; omitting env vars cleanly falls back to `LocalStorageActivityRepository`.
- **Relational Schema (`supabase/migrations/001_initial_schema.sql`)**:
  - `profiles` (linked 1:1 to `auth.users`, auto-created on signup via `handle_new_user()` trigger)
  - `categories` (per-user categories, pre-seeded with `study`, `work`, `health`, `personal`, `errands`, `other` on signup)
  - `scheduled_events` (fixed `start_time`/`end_time`, `location`, `reminder_minutes`, `completed`, `client_local_id`, future recurrence hooks `recurrence_rule` & `recurrence_parent_id`)
  - `flexible_tasks` (`estimated_minutes`, `priority`, `notes`, `reminder_time`, `completed`, `status`, `position`, `original_date`, `client_local_id`, future recurrence hooks)
  - `rollover_decisions` (FK strictly to `flexible_tasks(id)` on delete cascade — schema-level guarantee that scheduled events never roll over)
  - `daily_notes` (unique per `(user_id, date)`)
- **Row Level Security (RLS)**:
  - Enabled on all 6 tables with explicit `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies enforcing `(select auth.uid()) = user_id` (and `id` on `profiles`).
- **Authentication (`src/features/auth/useAuth.ts`, `AuthScreen.tsx`)**:
  - Email/password login & registration, persisted Supabase sessions across browser refreshes, protected calendar gate, loading states, error/confirmation feedback, and sign-out controls on desktop & mobile.
- **Repository Migration & Multi-Device Sync (`src/services/supabaseActivityRepository.ts`, `useActivities.ts`)**:
  - `SupabaseActivityRepository` implements `ActivityRepository` + `subscribe()` using Supabase Realtime (`postgres_changes` filtered by `user_id`) plus automatic refresh on network reconnection and tab focus.
  - Offline detection & cloud error recovery banners with manual **Retry Sync**.
- **Safe LocalStorage Migration (`src/features/migration/localMigrationService.ts`, `MigrationModal.tsx`)**:
  - Detects existing `dailyflow:v1:activities` and `dailyflow:v1:daily_notes` after login.
  - Requires explicit user confirmation, uses `client_local_id` unique indexes to guarantee zero duplicates even if interrupted/retried, merges conflicting daily notes without overwriting cloud notes, preserves rollover history, and clears LocalStorage ONLY after cloud read-back verification confirms 100% of records exist.


---

## 10. M6 Public Website, Auth Routing, Keyboard Navigation, Theme Persistence & PWA

### Routing & Vercel Configuration (`src/App.tsx`, `vercel.json`)
- `/` — Public homepage (`HomePage.tsx`) accessible without authentication, featuring `"Plan your days. Not every minute."`, an interactive `CalendarHeroPreview`, all 7 implemented features, How DailyFlow Works, desktop/mobile showcase, and footer.
- `/login`, `/signup`, `/forgot-password` — Dedicated authentication pages (`LoginPage.tsx`, `SignupPage.tsx`, `ForgotPasswordPage.tsx`) built on existing Supabase Auth with show/hide passwords, session persistence toggle, email confirmation handling, and password recovery callback flow.
- `/app` — Protected calendar workspace; unauthenticated visitors redirect to `/login`; authenticated visitors on `/login` or `/signup` redirect to `/app`.
- `vercel.json` — SPA rewrites to `/index.html` while keeping `/manifest.webmanifest`, `/sw.js`, `/workbox-*.js`, `/icons/*`, and `/assets/*` served directly.
- **Supabase Redirect URLs (Production Deployment)**: Add `https://<your-vercel-domain>/login`, `https://<your-vercel-domain>/forgot-password`, and `https://<your-vercel-domain>/app` under **Supabase Dashboard -> Authentication -> URL Configuration -> Redirect URLs**.

### Desktop Keyboard Navigation (`src/features/calendar/useCalendarKeyboardNav.ts`)
- `←` / `→` moves the starting date backward/forward by `1` day.
- `Shift + ←` / `Shift + →` jumps backward/forward by the full selected window (`3`, `5`, or `7` days).
- Active only on desktop (`>= 1024px`) when no modal/dialog or drag-and-drop operation is active, and strictly ignores `INPUT`, `TEXTAREA`, `SELECT`, `contenteditable`, combobox/menu/dialog targets, drag handles, and browser modifier chords (`Ctrl`/`Cmd`/`Alt`).

### Theme Persistence (`index.html`, `src/features/theme/useTheme.ts`)
- Supports `Light`, `Dark`, and `System` (`prefers-color-scheme`) preferences stored in `dailyflow:v1:theme`.
- Synchronous inline `<head>` script in `index.html` applies `data-theme` and `<meta name="theme-color">` before first paint to prevent theme flash on load.
- Authenticated users synchronize `light` / `dark` preference to `profiles.preferred_theme` in Supabase.

### Progressive Web App (`vite.config.ts`, `public/icons/*`, `src/features/pwa/*`)
- Manifest: `name: "DailyFlow"`, `display: "standalone"`, `start_url: "/app"`, `theme_color: "#3653d4"`, `background_color: "#efece6"`, custom PNG icons (`192x192`, `512x512`, `512x512` maskable) + `favicon.svg`.
- Service Worker (`vite-plugin-pwa`, `registerType: 'prompt'`): precaches static app shell assets for offline app-shell launch and shows a safe **Update Now** prompt when a new version is ready (`PwaPrompts.tsx`).
- **Security Policy**: All `https://*.supabase.co/*` requests use `NetworkOnly` so authenticated Supabase responses and private user data are never cached in the service worker. Offline mode transparently reports that cloud writes require reconnection.
- **Installing DailyFlow**: Click **Install DailyFlow** when prompted (or use the browser address bar install icon on Chrome/Edge desktop or **Add to Home Screen** on Android Chrome).


---

## 11. Database Safety, Backup & Incremental Migration Policy (Supabase Free Plan)

Before M7.1 and every subsequent schema change, DailyFlow enforces strict Free-plan data-preservation rules (full procedure in [`supabase/BACKUP_AND_RESTORE.md`](./supabase/BACKUP_AND_RESTORE.md)):

- **Free Plan Only:** No paid Supabase add-ons or external backup services.
- **Protected User Tables (6):** `profiles`, `categories`, `scheduled_events`, `flexible_tasks`, `rollover_decisions`, `daily_notes`.
- **Complete All-Users Pre-Migration Backups:** Before every significant migration, export the full `public` schema + **all users'** data via native `pg_dump` + `psql` over Supabase's Session-Mode Pooler (`../dailyflow-backups/backup-all-users.ps1`, zero Docker/Podman required), keeping `export-user-backup.mjs` as a secondary personal-account recovery option.
- **Off-Repo Storage Only:** All backups stay outside GitHub (`../dailyflow-backups/`) and outside production DB; `.gitignore` blocks `backups/`, `*.dump`, `*.backup`, `*.bak.sql`, `*.bak.json`.
- **Non-Destructive Incremental Migrations Only:** Never drop, reset, truncate, or unnecessarily recreate existing tables; always use incremental `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` / `CREATE TABLE IF NOT EXISTS` migrations while preserving existing records, foreign keys, `user_id` ownership, and RLS policies.
- **Post-Migration Verification & Approval Gate:** Verify existing records after every migration, and ask for explicit user approval before any potentially destructive database operation.


---

## 12. M7.1 Architecture — Recurring Flexible Tasks, Custom Categories & Rollover Fix

### 1. Optional Recurring Flexible Tasks (`recurrenceLogic.ts`, `recurring_task_series`)
- **Opt-In Only:** Repeat toggle defaults to OFF; scheduled events remain unchanged.
- **Any Weekday Combination:** Users choose any subset of `Mon`–`Sun` plus optional `startDate` and `endDate`.
- **Independent Occurrences & Duplicate Prevention:**
  - `recurring_task_series` stores the user-owned template with strict RLS + Realtime.
  - Visible/recent dates are idempotently materialized into real `flexible_tasks` rows carrying `recurrence_series_id`, `recurrence_occurrence_date`, and `recurrence_rule`.
  - PostgreSQL constraint `UNIQUE (user_id, recurrence_series_id, recurrence_occurrence_date)` guarantees zero duplicates even across concurrent devices.
  - Moving an occurrence updates `date` while keeping `recurrence_occurrence_date`, so the original weekday is never regenerated.
  - Skipping sets `status = 'skipped'`, hiding the card and excluding it from rollover while preventing regeneration.
  - Editing supports **This occurrence only**, **Future occurrences**, and **All incomplete**, plus **Skip occurrence**, **Stop series**, and **Delete series**.

### 2. Custom Categories + Entertainment (`categoryRepository.ts`, `useCategories.ts`, `SettingsPage.tsx`)
- **7th Default Category:** `Entertainment` added idempotently for all existing and new users via `003_m7_1_recurrence_categories_rollover.sql` + updated `handle_new_user()` trigger.
- **Full CRUD & Sync:** Protected `/app/settings` page displays default & custom categories, 12 accessible light/dark color swatches, case-insensitive per-user name uniqueness, and Supabase Realtime sync across devices.
- **Zero-Loss Deletion:** Deleting any non-fallback category checks usage across `scheduled_events`, `flexible_tasks`, and `recurring_task_series` and requires reassignment to another category or `Other` before removal.

### 3. Manual Rollover Fix (`rolloverLogic.ts`, `RolloverReviewModal.tsx`)
- Renamed **Move to Tomorrow** -> **Move to Today** (`action = 'move_today'`), always moving any overdue flexible task directly to the actual current local `YYYY-MM-DD` date (`todayIso`), never `originalTaskDate + 1` or `today + 1`.
- Preserves `move_tomorrow` in the DB check constraint so all existing historical `rollover_decisions` remain intact.


---

## 13. M7.15 Architecture — Mobile Calendar UX, Date Navigation & Smart Scheduling

1. **Mobile Scheduled-Event Checkbox (`ActivityCards.tsx`):**
   - Vertically centered on the right of `ScheduledEventItem` (`items-center`) with a `44 × 44 px` mobile touch target (`h-11 w-11`) and a larger balanced circular checkbox (`h-6 w-6` mobile, `lg:h-5 lg:w-5` desktop).
2. **Automatic Mobile Active-Day Scroll-Spy (`useMobileActiveDay.ts`, `CalendarHeader.tsx`):**
   - `IntersectionObserver` + `requestAnimationFrame`-throttled visible-area evaluation with 24px hysteresis tracks which `#day-YYYY-MM-DD` card is primary in the `< 1024px` mobile viewport and moves the solid blue active highlight across all 3-, 5-, and 7-day views cleanly while scrolling down or up.
   - Programmatic smooth-scroll locks pause spy flicker on tap and clear immediately on manual `wheel`/`touchstart`.
3. **Fixed `TODAY` Navigation (`App.tsx`, `useCalendarState.ts`, `CalendarHeader.tsx`, `MobileCalendarSheet.tsx`):**
   - Always resolves the actual current local calendar date (`startOfDay(new Date())`), updates `today` + `startDate`, and smoothly scrolls back to `#day-<todayIso>` on mobile even when today is already inside the visible 3/5/7-day window.
4. **Scheduled-Event Date Indicators (`App.tsx`, `CalendarHeader.tsx`, `MiniCalendar.tsx`):**
   - Derives `scheduledDates` strictly from `kind === 'scheduled'` activities (excluding flexible tasks) and renders a single subtle amber dot underneath the date number in both the mobile date strip and desktop/mobile monthly `MiniCalendar`, coexisting cleanly with Today and active highlights.
5. **Overnight Scheduled Events (`004_m7_15_overnight_scheduled_events.sql`, `timeUtils.ts`, `ActivityModal.tsx`, `ActivityCards.tsx`, repositories):**
   - Minimal non-destructive incremental migration adds `end_date date` to `public.scheduled_events` (backfilled to `date`) and updates the check constraint to allow `end_date > date` while preserving `end_time > start_time` for same-day events and keeping all RLS policies untouched.
   - When `endTime <= startTime`, the modal prompts `"Does this event end the next day?"` (`Yes, next day` / `No, change the time`), anchors the event to its start date with zero duplicate next-day rows, calculates overnight duration accurately, and renders `22:00 (26 Nov) – 01:00 (27 Nov)`.
6. **Smart Automatic End-Time Adjustment (`timeUtils.ts`, `ActivityModal.tsx`):**
   - Defaults to a 60-minute duration and shifts `endTime` whenever `startTime` changes, preserving exact minutes and midnight transitions.
   - Remembers manually edited durations (e.g., 2h or 3h) so subsequent `startTime` edits maintain the user's chosen duration.


---

## 14. M7.2 Architecture — Smart Reminders, Web Push Notifications & Completed-Task Ordering

1. **Automatic Completed-Task Ordering (`rolloverLogic.ts`, `005_m7_2_notifications_and_completion.sql`):**
   - Adds `completed_at timestamptz` (maintained by DB triggers + optimistic UI updates) to `scheduled_events` and `flexible_tasks`.
   - `partitionDayActivities` independently sorts each date's Scheduled Events and Flexible Tasks so unchecked items always appear first (preserving chronological / manual position order) and completed items automatically move to the bottom in stable completion sequence (`completedAt` ascending). Unchecking returns the item to the unchecked section without altering dates, times, or recurrence rules.
2. **Scheduled, Flexible & Recurring Reminders (`ActivityModal.tsx`, `reminderLogic.ts`):**
   - Scheduled events support No reminder, At event time (`0`), 5/10/15/30/60 min before, and Custom clock time (`reminder_time`), pre-populated from per-user Settings defaults and compatible with overnight events.
   - Flexible tasks & M7.1 recurring occurrences support quick presets (`09:00 AM`, `12:00 PM`, `06:00 PM`) and custom times without converting tasks into scheduled slots.
3. **Web Push, Snooze, Daily Agenda & Multi-User Isolation (`src/sw.ts`, `supabase/functions/*`, `NotificationsSettingsSection.tsx`, `useNotifications.ts`):**
   - Custom Workbox `injectManifest` Service Worker (`src/sw.ts`) handles Web Push `push` and `notificationclick` (deep-link open + background snooze action) while keeping Supabase API calls `NetworkOnly`.
   - Four per-user RLS tables (`notification_preferences`, `push_subscriptions` with `register_push_subscription` account-switch claim RPC, `notification_snoozes` with auto-cancel triggers on complete/skip/delete, and `notification_deliveries` with `UNIQUE(user_id, idempotency_key)` duplicate prevention).
   - Free-plan server-side delivery via Supabase Edge Functions (`send-reminders`, `snooze-action`) + `pg_cron`/`pg_net` 1-minute schedule (`supabase/PUSH_NOTIFICATIONS_SETUP.md`), paired with a foreground in-app reminder + snooze toast (`InAppReminderToast.tsx`) sharing the same idempotency keys.
   - Sign-out unsubscribes and deletes the browser endpoint for the outgoing user so shared devices never cross-deliver notifications between accounts.
