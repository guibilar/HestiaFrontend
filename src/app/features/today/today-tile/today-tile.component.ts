import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  inject,
  input,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { TodayCard, TodaySeverity } from '../../../core/models/outputs/today-output-dto';
import { registryModule } from '../../../core/modules/module-registry';
import { IconName } from '../../../shared/ui/icon/icon.component';
import { StatCardComponent, StatTone } from '../../../shared/ui/stat-card/stat-card.component';
import { fillTodayText, formatTodayValue } from '../today-text';

/** Tile icons by card kind. A kind not in the list gets the module icon. */
const TILE_ICONS: Record<string, IconName> = {
  spent: 'calendar',
  'left-over': 'wallet',
  'net-worth': 'trending-up',
  budgets: 'budgets',
  gics: 'bank',
};

const TONES: Record<TodaySeverity, StatTone> = {
  Neutral: 'neutral',
  Good: 'good',
  Warning: 'warning',
  Bad: 'bad',
};

/**
 * One tile of `GET /api/today`, on Today and on the Money dashboard. The server owns the rules and the words; this only
 * fills in the values with the app's formats (and privacy mode). A tile with a link in this app opens it.
 */
@Component({
  selector: 'app-today-tile',
  imports: [NgTemplateOutlet, RouterLink, StatCardComponent],
  template: `
    @if (link(); as link) {
      <a [routerLink]="link" class="stat-link"><ng-container *ngTemplateOutlet="figure" /></a>
    } @else {
      <ng-container *ngTemplateOutlet="figure" />
    }
    <ng-template #figure>
      <app-stat-card
        [label]="card().title"
        [icon]="icon()"
        [value]="value()"
        [hint]="text() || null"
        [hintIcon]="trendIcon()"
        [tone]="tone()"
        [compact]="compact()"
      />
    </ng-template>
  `,
  styles: `
    /* As tall as the other tiles in its row. */
    :host {
      display: block;
      height: 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TodayTileComponent {
  private readonly router = inject(Router);

  readonly card = input.required<TodayCard>();
  readonly compact = input(false, { transform: booleanAttribute });

  /** The text with its values filled in. */
  readonly text = computed(() => fillTodayText(this.card().text, this.card().values));
  readonly tone = computed<StatTone>(() => TONES[this.card().severity] ?? 'neutral');
  readonly trendIcon = computed<IconName | null>(() => {
    const trend = this.card().trend;
    return trend === 'Up' ? 'trending-up' : trend === 'Down' ? 'trending-down' : null;
  });
  readonly icon = computed<IconName>(
    () => TILE_ICONS[this.card().kind] ?? registryModule(this.card().module)?.icon ?? 'dashboard',
  );

  /**
   * The card link as a route of this app, with its query string and fragment. Only a path in this app ("/money/…")
   * becomes a link; anything else gives none.
   */
  readonly link = computed(() => {
    const link = this.card().link;
    if (!link || !link.startsWith('/') || link.startsWith('//')) return null;
    return this.router.parseUrl(link);
  });

  /** The big value; "—" when the server does not know it. Not a computed: privacy mode changes the format. */
  value(): string {
    const value = this.card().value;
    return value ? formatTodayValue(value) : '—';
  }
}
