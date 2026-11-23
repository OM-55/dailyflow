import { useState } from 'react';
import { CheckCircle2, Download, RefreshCw, X } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import type { PwaState } from './usePwa';

export interface PwaPromptsProps {
  pwa: PwaState;
}

export function PwaPrompts({ pwa }: PwaPromptsProps) {
  const [installDismissed, setInstallDismissed] = useState(false);

  const showInstall = pwa.canInstall && !installDismissed && !pwa.needRefresh;
  const showAnything = pwa.needRefresh || pwa.offlineReady || showInstall;

  if (!showAnything) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-40 flex max-w-sm flex-col gap-2.5 px-3 sm:px-0"
      aria-live="polite"
    >
      {pwa.needRefresh && (
        <Card
          elevated
          data-testid="pwa-update-prompt"
          className="flex items-start gap-3 border-border-today bg-surface p-3.5 shadow-[var(--df-shadow-md)]"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--df-radius-sm)] bg-accent-soft text-accent-text">
            <RefreshCw className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <p className="text-xs font-semibold text-ink-primary">
                Update available
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                A newer version of DailyFlow is ready. Reload safely to apply it.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Button variant="primary" size="sm" onClick={() => void pwa.applyUpdate()}>
                Update Now
              </Button>
              <Button variant="ghost" size="sm" onClick={pwa.dismissUpdate}>
                Later
              </Button>
            </div>
          </div>
        </Card>
      )}

      {showInstall && (
        <Card
          elevated
          data-testid="pwa-install-prompt"
          className="flex items-start gap-3 border-border-subtle bg-surface p-3.5 shadow-[var(--df-shadow-md)]"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--df-radius-sm)] bg-accent-soft text-accent-text">
            <Download className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <p className="text-xs font-semibold text-ink-primary">
                Install DailyFlow
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Launch DailyFlow in its own standalone window on desktop or mobile.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                variant="primary"
                size="sm"
                onClick={() => void pwa.promptInstall()}
              >
                Install App
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setInstallDismissed(true)}
              >
                Dismiss
              </Button>
            </div>
          </div>
        </Card>
      )}

      {pwa.offlineReady && !pwa.needRefresh && (
        <Card
          elevated
          data-testid="pwa-offline-ready"
          className="flex items-center justify-between gap-3 border-border-subtle bg-surface px-3.5 py-2.5 shadow-[var(--df-shadow-md)]"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-ink-primary">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
            <span>App shell ready for offline launch</span>
          </div>
          <button
            type="button"
            onClick={pwa.dismissOfflineReady}
            aria-label="Dismiss offline ready notice"
            className="text-ink-muted hover:text-ink-primary cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </Card>
      )}
    </div>
  );
}
