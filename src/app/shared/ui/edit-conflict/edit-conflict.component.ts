import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * The save was refused (409): the thing was changed somewhere else after the person opened it. What was typed stays in
 * the form; the person keeps it (it replaces the other version) or discards it. The content shows the other version.
 */
@Component({
  selector: 'app-edit-conflict',
  template: `
    <div class="alert alert-warning mb-0 d-flex flex-column gap-2" role="alert">
      <span
        >The {{ what() }} was changed somewhere else after you opened it. Your changes are not saved
        yet.</span
      >
      <ng-content />
      <div class="d-flex flex-wrap gap-2">
        <button
          type="button"
          class="btn btn-sm btn-outline-secondary"
          [disabled]="busy()"
          (click)="keepMine.emit()"
          data-testid="keep-mine"
        >
          Save mine anyway
        </button>
        <button
          type="button"
          class="btn btn-sm btn-outline-danger"
          [disabled]="busy()"
          (click)="discardMine.emit()"
          data-testid="discard-mine"
        >
          Discard my changes
        </button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditConflictComponent {
  /** "document", "item", … */
  readonly what = input.required<string>();
  readonly busy = input(false);
  readonly keepMine = output<void>();
  readonly discardMine = output<void>();
}
