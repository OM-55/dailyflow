import { useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { StickyNote, X } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import type { ISODateString } from '@/types/activity';

export interface DailyNoteModalProps {
  date: ISODateString | null;
  initialContent: string;
  onSave: (date: ISODateString, content: string) => Promise<void>;
  onClose: () => void;
}

export function DailyNoteModal({
  date,
  initialContent,
  onSave,
  onClose,
}: DailyNoteModalProps) {
  const [content, setContent] = useState(initialContent);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setContent(initialContent);
    setError(null);
  }, [initialContent, date]);

  useEffect(() => {
    if (!date) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [date, onClose]);

  if (!date) return null;

  const formattedDate = format(parseISO(date), 'EEEE, MMMM d, yyyy');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSaving(true);
    try {
      await onSave(date, content);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save daily note.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Daily notes for ${formattedDate}`}
      onClick={onClose}
    >
      <Card
        elevated
        className="w-full max-w-md overflow-hidden shadow-[var(--df-shadow-md)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4 bg-surface">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--df-radius-sm)] bg-accent-soft text-accent-text">
              <StickyNote className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-ink-primary">Daily Notes</h2>
              <p className="text-xs text-ink-secondary truncate">{formattedDate}</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close daily notes"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={6}
            placeholder="Capture context, reflections, or reminders for this day..."
            className="w-full rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted px-3 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none resize-y"
            autoFocus
          />

          {error && (
            <div
              role="alert"
              className="rounded-[var(--df-radius-sm)] border border-danger-border bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            {initialContent ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  setError(null);
                  setIsSaving(true);
                  try {
                    await onSave(date, '');
                    onClose();
                  } catch (err) {
                    setError(
                      err instanceof Error ? err.message : 'Unable to clear daily note.',
                    );
                  } finally {
                    setIsSaving(false);
                  }
                }}
                disabled={isSaving}
                className="text-danger hover:bg-danger-soft hover:text-danger"
              >
                Clear note
              </Button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={onClose} disabled={isSaving}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={isSaving}>
                Save Note
              </Button>
            </div>
          </div>
        </form>
      </Card>
    </div>
  );
}
