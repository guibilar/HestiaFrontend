import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { GicEventKind } from '../../core/models/enums/gic';
import { GicEvent } from '../../core/models/outputs/gic-output-dto';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { formatDay } from '../../shared/utils/format';

/** How many payments show before "Show all". */
export const PAYMENTS_SHOWN = 5;

/**
 * What the issuers of the GICs pay in the next twelve months: each interest payment and each maturity, with its
 * amount. The Calendar shows the same days without the amounts.
 */
@Component({
  selector: 'app-gic-payments',
  imports: [MoneyPipe, IconComponent],
  template: `
    <div class="card mb-3">
      <div class="card-body pb-2">
        <h2 class="h6 mb-1">Coming payments</h2>
        <p class="small text-body-secondary mb-0">
          {{ total() | money }} comes back in the next twelve months
        </p>
      </div>
      <ul class="list-group list-group-flush" aria-label="Coming payments">
        @for (event of shown(); track event.gicId + event.date) {
          <li class="list-group-item d-flex align-items-center gap-3">
            <app-icon
              class="text-body-secondary flex-shrink-0"
              [name]="event.kind === Kind.Maturity ? 'bank' : 'wallet'"
              [size]="18"
            />
            <div class="flex-grow-1 min-w-0">
              <div class="fw-medium text-truncate" [title]="event.issuer">{{ event.issuer }}</div>
              <div class="small text-body-secondary text-truncate">
                {{ event.kind === Kind.Maturity ? 'Matures' : 'Interest' }} ·
                {{ day(event.date) }} · {{ event.accountName }}
              </div>
            </div>
            <div class="fw-semibold text-nowrap">{{ event.amount | money }}</div>
          </li>
        }
      </ul>
      @if (events().length > limit) {
        <div class="card-body py-2">
          <button
            type="button"
            class="btn btn-link btn-sm p-0"
            [attr.aria-expanded]="showAll()"
            (click)="showAll.set(!showAll())"
          >
            {{ showAll() ? 'Show fewer' : 'Show all ' + events().length }}
          </button>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GicPaymentsComponent {
  /** By day; not empty (the page shows the card only with payments). */
  readonly events = input.required<GicEvent[]>();

  protected readonly Kind = GicEventKind;
  protected readonly limit = PAYMENTS_SHOWN;
  readonly showAll = signal(false);
  readonly shown = computed(() =>
    this.showAll() ? this.events() : this.events().slice(0, PAYMENTS_SHOWN),
  );
  readonly total = computed(() => sum(this.events()));

  day(value: string): string {
    return formatDay(value);
  }
}

/** The sum in whole cents: floating point would leave a fraction of a cent. */
function sum(events: GicEvent[]): number {
  return Math.round(events.reduce((cents, event) => cents + event.amount * 100, 0)) / 100;
}
