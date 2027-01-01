import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { TodayRepository } from '../../../core/api/today-repository';
import { DataChangesService } from '../../../core/data/data-changes.service';
import { ErrorStateComponent } from '../../../shared/ui/error-state/error-state.component';
import { SkeletonComponent } from '../../../shared/ui/skeleton/skeleton.component';
import { keptValueOf } from '../../../shared/utils/resource-value';
import { TodayTileComponent } from '../../today/today-tile/today-tile.component';

/** The module name of the finance tiles in `GET /api/today`. */
const MONEY = 'Money';

/**
 * The headline numbers of Money on the dashboard: the Money tiles of `GET /api/today`, the same as on Today. The server
 * owns the rules. A tile whose report did not load says so itself.
 */
@Component({
  selector: 'app-finance-tiles',
  imports: [ErrorStateComponent, SkeletonComponent, TodayTileComponent],
  templateUrl: './finance-tiles.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FinanceTilesComponent {
  private readonly todayRepository = inject(TodayRepository);
  private readonly dataChanges = inject(DataChangesService);

  /** Clicks on "Retry". */
  private readonly retries = signal(0);
  /** The data version when the page opened: a later version means the data changed since. */
  private readonly firstVersion = this.dataChanges.version();

  /** The first load can use the server's short cache. A retry, or a change to the data, asks for a new answer. */
  private readonly answer = rxResource({
    params: () => ({ version: this.dataChanges.version(), retries: this.retries() }),
    stream: ({ params }) =>
      this.todayRepository.get(params.retries > 0 || params.version !== this.firstVersion),
  });
  /** The last answer stays while the next one loads. */
  private readonly today = keptValueOf(this.answer);

  readonly tiles = computed(() =>
    (this.today()?.cards ?? []).filter((card) => card.module === MONEY && card.type === 'Tile'),
  );

  /** No answer, or one without the Money tiles (the whole module failed). */
  readonly failed = computed(
    () => this.tiles().length === 0 && (!!this.answer.error() || this.today() !== undefined),
  );

  /** The places that show while the first answer loads: the four tiles that are always there. */
  protected readonly places = [1, 2, 3, 4];

  retry(): void {
    this.retries.update((n) => n + 1);
  }
}
