import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  booleanAttribute,
  inject,
  input,
  signal,
} from '@angular/core';
import { IconComponent, IconName } from '../icon/icon.component';

let nextId = 0;

/**
 * A button that opens a small list of actions. The items are projected: buttons or links with the class
 * `dropdown-item`. A click on an item, a click outside, or Escape closes the list.
 */
@Component({
  selector: 'app-menu',
  imports: [IconComponent],
  host: {
    class: 'dropdown d-inline-block',
    '(document:click)': 'onDocumentClick($event)',
    '(keydown.escape)': 'onEscape($event)',
  },
  template: `
    <button
      type="button"
      class="btn btn-sm d-inline-flex align-items-center gap-1"
      [class.btn-outline-primary]="!quiet()"
      [class.btn-link]="quiet()"
      [class.text-body-secondary]="quiet()"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="id"
      [attr.aria-label]="ariaLabel() || null"
      [disabled]="disabled()"
      (click)="open.set(!open())"
    >
      <app-icon [name]="icon()" [size]="14" /> {{ label() }}
    </button>
    <div class="dropdown-menu dropdown-menu-end" [class.show]="open()" [id]="id">
      <ng-content />
    </div>
  `,
  styles: `
    .dropdown-menu {
      top: 100%;
      right: 0;
      margin-top: 0.25rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MenuComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly label = input.required<string>();
  readonly icon = input<IconName>('more');
  /** A name for screen readers, when the label alone does not say what the menu is for. */
  readonly ariaLabel = input('');
  /** A text button, for a menu beside more important buttons. */
  readonly quiet = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly open = signal(false);
  readonly id = `menu-${nextId++}`;

  onDocumentClick(event: MouseEvent): void {
    if (!this.open()) return;
    const target = event.target as Element;
    const inside = this.host.nativeElement.contains(target);
    // The menu's own button toggles it. An item does its work, then the menu closes.
    if (!inside || target.closest('.dropdown-menu')) this.open.set(false);
  }

  onEscape(event: Event): void {
    if (!this.open()) return;
    event.stopPropagation();
    this.open.set(false);
    this.host.nativeElement.querySelector('button')?.focus();
  }
}
