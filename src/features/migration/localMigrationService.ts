import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Activity,
  DailyNote,
  FlexibleTask,
  ISODateString,
  ScheduledEvent,
} from '@/types/activity';

export const LOCAL_ACTIVITIES_KEY = 'dailyflow:v1:activities';
export const LOCAL_DAILY_NOTES_KEY = 'dailyflow:v1:daily_notes';

export interface LocalDataSummary {
  activities: Activity[];
  dailyNotes: Record<ISODateString, DailyNote>;
  scheduledCount: number;
  flexibleCount: number;
  notesCount: number;
  totalCount: number;
  hasData: boolean;
}

export interface MigrationResult {
  importedScheduled: number;
  importedFlexible: number;
  importedNotes: number;
  skippedDuplicates: number;
  verified: boolean;
}

export function inspectLocalData(): LocalDataSummary {
  let activities: Activity[] = [];
  let dailyNotes: Record<ISODateString, DailyNote> = {};

  try {
    const rawActivities = window.localStorage.getItem(LOCAL_ACTIVITIES_KEY);
    if (rawActivities) {
      const parsed = JSON.parse(rawActivities);
      if (Array.isArray(parsed)) {
        activities = parsed as Activity[];
      }
    }
  } catch {
    activities = [];
  }

  try {
    const rawNotes = window.localStorage.getItem(LOCAL_DAILY_NOTES_KEY);
    if (rawNotes) {
      const parsed = JSON.parse(rawNotes);
      if (parsed && typeof parsed === 'object') {
        dailyNotes = parsed as Record<ISODateString, DailyNote>;
      }
    }
  } catch {
    dailyNotes = {};
  }

  const scheduledCount = activities.filter((a) => a.kind === 'scheduled').length;
  const flexibleCount = activities.filter((a) => a.kind === 'flexible').length;
  const notesCount = Object.values(dailyNotes).filter((n) => n?.content?.trim()).length;
  const totalCount = scheduledCount + flexibleCount + notesCount;

  return {
    activities,
    dailyNotes,
    scheduledCount,
    flexibleCount,
    notesCount,
    totalCount,
    hasData: totalCount > 0,
  };
}

/**
 * Safely migrates existing LocalStorage activities and daily notes to Supabase.
 *
 * Safety guarantees:
 * 1. Idempotent via `client_local_id` — safe to re-run after an interrupted attempt.
 * 2. Never duplicates already-imported scheduled events or flexible tasks.
 * 3. Never silently overwrites existing cloud daily notes (merges instead).
 * 4. Preserves dates, completion, durations, categories, priorities, notes & rollover history.
 * 5. Only clears LocalStorage AFTER cloud verification confirms every record exists.
 */
export async function migrateLocalDataToCloud(
  client: SupabaseClient,
  userId: string,
): Promise<MigrationResult> {
  const local = inspectLocalData();
  if (!local.hasData) {
    return {
      importedScheduled: 0,
      importedFlexible: 0,
      importedNotes: 0,
      skippedDuplicates: 0,
      verified: true,
    };
  }

  const scheduledItems = local.activities.filter(
    (a): a is ScheduledEvent => a.kind === 'scheduled',
  );
  const flexibleItems = local.activities.filter(
    (a): a is FlexibleTask => a.kind === 'flexible',
  );
  const localNotesList = Object.values(local.dailyNotes).filter((n) =>
    n?.content?.trim(),
  );

  // Load user's category map & existing cloud client_local_ids + notes in parallel
  const [catRes, existingSchedRes, existingFlexRes, existingNotesRes] = await Promise.all([
    client.from('categories').select('id, slug').eq('user_id', userId),
    client
      .from('scheduled_events')
      .select('client_local_id')
      .eq('user_id', userId)
      .not('client_local_id', 'is', null),
    client
      .from('flexible_tasks')
      .select('id, client_local_id')
      .eq('user_id', userId)
      .not('client_local_id', 'is', null),
    client.from('daily_notes').select('date, content').eq('user_id', userId),
  ]);

  if (existingSchedRes.error) throw new Error(existingSchedRes.error.message);
  if (existingFlexRes.error) throw new Error(existingFlexRes.error.message);
  if (existingNotesRes.error) throw new Error(existingNotesRes.error.message);

  const categoryIdBySlug = new Map<string, string>();
  for (const row of catRes.data ?? []) {
    categoryIdBySlug.set(row.slug as string, row.id as string);
  }

  const existingSchedIds = new Set(
    (existingSchedRes.data ?? []).map((r) => r.client_local_id as string),
  );
  const existingFlexIds = new Set(
    (existingFlexRes.data ?? []).map((r) => r.client_local_id as string),
  );
  const existingCloudNotes = new Map<string, string>(
    (existingNotesRes.data ?? []).map((r) => [r.date as string, r.content as string]),
  );

  let importedScheduled = 0;
  let importedFlexible = 0;
  let importedNotes = 0;
  let skippedDuplicates = 0;

  // 1. Import Scheduled Events (skip already migrated client_local_ids)
  const newScheduledPayloads = scheduledItems
    .filter((item) => {
      if (existingSchedIds.has(item.id)) {
        skippedDuplicates += 1;
        return false;
      }
      return true;
    })
    .map((item) => ({
      user_id: userId,
      client_local_id: item.id,
      title: item.title.trim(),
      date: item.date,
      end_date: item.endDate ?? item.date,
      start_time: item.startTime,
      end_time: item.endTime,
      category_slug: item.category,
      category_id: categoryIdBySlug.get(item.category) ?? null,
      location: item.location?.trim() || null,
      description: item.description?.trim() || null,
      reminder_minutes: item.reminderMinutes ?? null,
      reminder_time: item.reminderTime || null,
      completed: item.completed,
      completed_at: item.completed ? (item.completedAt ?? item.updatedAt) : null,
      created_at: item.createdAt,
      updated_at: item.updatedAt,
    }));

  if (newScheduledPayloads.length > 0) {
    const { error } = await client
      .from('scheduled_events')
      .upsert(newScheduledPayloads, {
        onConflict: 'user_id,client_local_id',
        ignoreDuplicates: true,
      });
    if (error) {
      throw new Error(`Failed to import scheduled events: ${error.message}`);
    }
    importedScheduled = newScheduledPayloads.length;
  }

  // 2. Import Flexible Tasks + their Rollover History
  const newFlexibleItems = flexibleItems.filter((item) => {
    if (existingFlexIds.has(item.id)) {
      skippedDuplicates += 1;
      return false;
    }
    return true;
  });

  if (newFlexibleItems.length > 0) {
    const flexPayloads = newFlexibleItems.map((item) => ({
      user_id: userId,
      client_local_id: item.id,
      title: item.title.trim(),
      date: item.date,
      category_slug: item.category,
      category_id: categoryIdBySlug.get(item.category) ?? null,
      priority: item.priority,
      estimated_minutes:
        item.estimatedMinutes && item.estimatedMinutes > 0
          ? item.estimatedMinutes
          : null,
      description: item.description?.trim() || null,
      notes: item.notes?.trim() || null,
      reminder_time: item.reminderTime || null,
      completed: item.completed,
      status: item.status,
      position: Math.max(0, item.position),
      original_date: item.originalDate ?? null,
      created_at: item.createdAt,
      updated_at: item.updatedAt,
    }));

    const { data: insertedFlexRows, error: flexError } = await client
      .from('flexible_tasks')
      .upsert(flexPayloads, {
        onConflict: 'user_id,client_local_id',
        ignoreDuplicates: true,
      })
      .select('id, client_local_id');

    if (flexError) {
      throw new Error(`Failed to import flexible tasks: ${flexError.message}`);
    }

    const cloudIdByLocalId = new Map<string, string>(
      (insertedFlexRows ?? []).map((r) => [
        r.client_local_id as string,
        r.id as string,
      ]),
    );

    const rolloverPayloads: Array<{
      user_id: string;
      task_id: string;
      action: string;
      reviewed_on_date: string;
      from_date: string;
      to_date: string | null;
      decided_at: string;
    }> = [];

    for (const item of newFlexibleItems) {
      const cloudTaskId = cloudIdByLocalId.get(item.id);
      if (!cloudTaskId || !item.rolloverHistory?.length) continue;

      for (const decision of item.rolloverHistory) {
        rolloverPayloads.push({
          user_id: userId,
          task_id: cloudTaskId,
          action: decision.action,
          reviewed_on_date: decision.reviewedOnDate,
          from_date: decision.fromDate,
          to_date: decision.toDate ?? null,
          decided_at: decision.decidedAt,
        });
      }
    }

    if (rolloverPayloads.length > 0) {
      const { error: rolloverError } = await client
        .from('rollover_decisions')
        .insert(rolloverPayloads);
      if (rolloverError) {
        throw new Error(`Failed to import rollover history: ${rolloverError.message}`);
      }
    }

    importedFlexible = newFlexibleItems.length;
  }

  // 3. Import Daily Notes (never silently overwrite existing cloud notes)
  for (const localNote of localNotesList) {
    const trimmedLocal = localNote.content.trim();
    const existingCloud = existingCloudNotes.get(localNote.date);

    if (existingCloud) {
      if (existingCloud.includes(trimmedLocal)) {
        skippedDuplicates += 1;
        continue;
      }
      const merged = `${existingCloud}\n\n---\nImported local note:\n${trimmedLocal}`;
      const { error } = await client
        .from('daily_notes')
        .upsert(
          { user_id: userId, date: localNote.date, content: merged },
          { onConflict: 'user_id,date' },
        );
      if (error) throw new Error(`Failed to merge daily note: ${error.message}`);
      importedNotes += 1;
    } else {
      const { error } = await client
        .from('daily_notes')
        .upsert(
          { user_id: userId, date: localNote.date, content: trimmedLocal },
          { onConflict: 'user_id,date' },
        );
      if (error) throw new Error(`Failed to import daily note: ${error.message}`);
      importedNotes += 1;
    }
  }

  // 4. Verify every local item exists in cloud BEFORE clearing LocalStorage
  const [verifySchedRes, verifyFlexRes, verifyNotesRes] = await Promise.all([
    scheduledItems.length > 0
      ? client
          .from('scheduled_events')
          .select('client_local_id')
          .eq('user_id', userId)
          .in(
            'client_local_id',
            scheduledItems.map((s) => s.id),
          )
      : Promise.resolve({ data: [], error: null }),
    flexibleItems.length > 0
      ? client
          .from('flexible_tasks')
          .select('client_local_id')
          .eq('user_id', userId)
          .in(
            'client_local_id',
            flexibleItems.map((f) => f.id),
          )
      : Promise.resolve({ data: [], error: null }),
    localNotesList.length > 0
      ? client
          .from('daily_notes')
          .select('date')
          .eq('user_id', userId)
          .in(
            'date',
            localNotesList.map((n) => n.date),
          )
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (verifySchedRes.error || verifyFlexRes.error || verifyNotesRes.error) {
    throw new Error('Could not verify cloud migration. Local data was kept intact.');
  }

  const verifiedSched = new Set(
    (verifySchedRes.data ?? []).map((r) => r.client_local_id as string),
  );
  const verifiedFlex = new Set(
    (verifyFlexRes.data ?? []).map((r) => r.client_local_id as string),
  );
  const verifiedNotes = new Set(
    (verifyNotesRes.data ?? []).map((r) => r.date as string),
  );

  const allVerified =
    scheduledItems.every((s) => verifiedSched.has(s.id)) &&
    flexibleItems.every((f) => verifiedFlex.has(f.id)) &&
    localNotesList.every((n) => verifiedNotes.has(n.date));

  if (!allVerified) {
    throw new Error(
      'Migration verification was incomplete. Your local data has been preserved so you can retry safely.',
    );
  }

  // Safe to remove local data now that 100% of items are verified in Supabase
  window.localStorage.removeItem(LOCAL_ACTIVITIES_KEY);
  window.localStorage.removeItem(LOCAL_DAILY_NOTES_KEY);

  return {
    importedScheduled,
    importedFlexible,
    importedNotes,
    skippedDuplicates,
    verified: true,
  };
}
