import { useState } from 'react';
import { CheckCircle2, CloudUpload, Loader2, ShieldCheck, X } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import type {
  LocalDataSummary,
  MigrationResult,
} from './localMigrationService';

export interface MigrationModalProps {
  open: boolean;
  summary: LocalDataSummary;
  onConfirmMigrate: () => Promise<MigrationResult>;
  onClose: () => void;
}

export function MigrationModal({
  open,
  summary,
  onConfirmMigrate,
  onClose,
}: MigrationModalProps) {
  const [isMigrating, setIsMigrating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MigrationResult | null>(null);

  if (!open) return null;

  const handleImport = async () => {
    setError(null);
    setIsMigrating(true);
    try {
      const migrationResult = await onConfirmMigrate();
      setResult(migrationResult);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Migration was interrupted. Your local data has been kept intact.',
      );
    } finally {
      setIsMigrating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Import local activities to cloud"
      onClick={() => {
        if (!isMigrating) onClose();
      }}
    >
      <Card
        elevated
        className="w-full max-w-md overflow-hidden shadow-[var(--df-shadow-md)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border-subtle bg-surface px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--df-radius-sm)] bg-accent-soft text-accent-text">
              <CloudUpload className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-ink-primary">
                Import Local Data to Cloud
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Existing DailyFlow items were found in this browser.
              </p>
            </div>
          </div>

          <Button
            variant="ghost"
            size="icon"
            disabled={isMigrating}
            onClick={onClose}
            aria-label="Close import dialog"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="p-5 space-y-4">
          {result ? (
            <div className="space-y-3 text-center py-2">
              <CheckCircle2 className="mx-auto h-10 w-10 text-accent" />
              <div>
                <p className="text-sm font-semibold text-ink-primary">
                  Cloud import verified
                </p>
                <p className="mt-1 text-xs text-ink-secondary leading-relaxed">
                  Imported {result.importedScheduled} scheduled{' '}
                  {result.importedScheduled === 1 ? 'event' : 'events'},{' '}
                  {result.importedFlexible} flexible{' '}
                  {result.importedFlexible === 1 ? 'task' : 'tasks'}, and{' '}
                  {result.importedNotes} daily{' '}
                  {result.importedNotes === 1 ? 'note' : 'notes'}
                  {result.skippedDuplicates > 0
                    ? ` (${result.skippedDuplicates} already synced)`
                    : ''}
                  . Local browser copy has been safely cleared.
                </p>
              </div>
              <Button variant="primary" size="sm" onClick={onClose}>
                Continue to Calendar
              </Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted p-3 text-center">
                <div>
                  <p className="text-lg font-semibold tabular-nums text-ink-primary">
                    {summary.scheduledCount}
                  </p>
                  <p className="text-[11px] text-ink-muted">Scheduled</p>
                </div>
                <div>
                  <p className="text-lg font-semibold tabular-nums text-ink-primary">
                    {summary.flexibleCount}
                  </p>
                  <p className="text-[11px] text-ink-muted">Flexible</p>
                </div>
                <div>
                  <p className="text-lg font-semibold tabular-nums text-ink-primary">
                    {summary.notesCount}
                  </p>
                  <p className="text-[11px] text-ink-muted">Daily Notes</p>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted p-3 text-xs text-ink-secondary leading-relaxed">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <span>
                  Existing cloud activities are never overwritten. Duplicates are skipped
                  automatically, rollover history is preserved, and local data is only
                  cleared after cloud verification succeeds.
                </span>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-[var(--df-radius-sm)] border border-danger-border bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
                >
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isMigrating}
                  onClick={onClose}
                >
                  Not now
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={isMigrating}
                  onClick={handleImport}
                >
                  {isMigrating ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Importing & verifying...</span>
                    </>
                  ) : (
                    <>
                      <CloudUpload className="h-3.5 w-3.5" />
                      <span>Import to Cloud</span>
                    </>
                  )}
                </Button>
              </div>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
