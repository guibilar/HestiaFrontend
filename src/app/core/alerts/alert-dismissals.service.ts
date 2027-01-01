import { Injectable, inject, signal } from '@angular/core';
import { AlertRepository } from '../api/alert-repository';
import { DataChangesService } from '../data/data-changes.service';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { validationDetail } from '../../shared/utils/problem-detail';

/** What the service needs of an alert, or of a Today attention card. */
export interface DismissibleAlert {
  /** The alert, for the API. A server that cannot dismiss alerts does not send it on a Today card. */
  alertId?: string | null;
}

/**
 * Dismisses "Needs attention" items, one rule for Today and the Money dashboard. A dismissed item goes away at once, and
 * the server keeps it away until there is news about it. When it comes back, it is a new alert with a new id, so the ids
 * kept here never hide it.
 */
@Injectable({ providedIn: 'root' })
export class AlertDismissals {
  private readonly repository = inject(AlertRepository);
  private readonly toasts = inject(ToastService);
  private readonly dataChanges = inject(DataChangesService);

  /** The alerts dismissed here: an answer from before the dismissal can still have them. */
  private readonly dismissed = signal<ReadonlySet<string>>(new Set());

  /** The items without the ones dismissed here. */
  visible<T extends DismissibleAlert>(items: readonly T[]): T[] {
    const dismissed = this.dismissed();
    return items.filter((item) => !item.alertId || !dismissed.has(item.alertId));
  }

  dismiss(alertId: string): void {
    this.hide(alertId);
    this.repository.dismiss(alertId).subscribe({
      next: () =>
        this.toasts.successWithAction('Dismissed. It comes back if something changes.', {
          label: 'Undo',
          run: () => this.undo(alertId),
        }),
      error: (error: unknown) => {
        this.show(alertId);
        this.toasts.error(validationDetail(error, 'Could not dismiss this.'));
      },
    });
  }

  private undo(alertId: string): void {
    this.repository.restore(alertId).subscribe({
      next: () => {
        this.show(alertId);
        // The page can have a newer answer, without the item.
        this.dataChanges.changed();
      },
      error: (error: unknown) =>
        this.toasts.error(validationDetail(error, 'Could not bring this back.')),
    });
  }

  private hide(alertId: string): void {
    this.dismissed.update((ids) => new Set(ids).add(alertId));
  }

  private show(alertId: string): void {
    this.dismissed.update((ids) => new Set([...ids].filter((id) => id !== alertId)));
  }
}
