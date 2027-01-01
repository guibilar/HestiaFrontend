import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { DataChangesService } from '../../../core/data/data-changes.service';
import { TodayCard, TodayDto } from '../../../core/models/outputs/today-output-dto';
import { FinanceTilesComponent } from './finance-tiles.component';

function card(fields: Partial<TodayCard> & Pick<TodayCard, 'id' | 'kind' | 'title'>): TodayCard {
  return {
    module: 'Money',
    type: 'Tile',
    value: null,
    text: null,
    values: {},
    severity: 'Neutral',
    trend: null,
    link: null,
    ...fields,
  };
}

const SPENT = card({
  id: 'money.spent-this-month',
  kind: 'spent',
  title: 'Spent this month',
  value: { type: 'Money', number: 300 },
  text: '{difference} under a usual month by now',
  values: { difference: { type: 'Money', number: 33.33 } },
  severity: 'Good',
  trend: 'Down',
});
const NET_WORTH = card({
  id: 'money.net-worth',
  kind: 'net-worth',
  title: 'Net worth',
  text: 'Could not load this',
  link: '/money/net-worth',
});

function answer(cards: TodayCard[]): TodayDto {
  return {
    date: '2026-09-05',
    generatedAt: '2026-09-05T12:00:00Z',
    modules: [{ module: 'Money', status: cards.length > 0 ? 'Complete' : 'Failed' }],
    cards,
  };
}

describe('FinanceTilesComponent', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<FinanceTilesComponent>;
  const root = () => fixture.nativeElement as HTMLElement;
  // innerText: the label, value and hint are separate blocks.
  const tiles = () =>
    Array.from(root().querySelectorAll<HTMLElement>('app-stat-card')).map((tile) =>
      tile.innerText.replace(/\s+/g, ' ').trim(),
    );

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FinanceTilesComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(FinanceTilesComponent);
    TestBed.tick();
  });

  afterEach(() => http.verify());

  it('shows the Money tiles of Today, with their values, and no card of another kind or module', async () => {
    expect(root().querySelectorAll('app-skeleton').length).toBe(4);

    http
      .expectOne('/api/today')
      .flush(
        answer([
          SPENT,
          NET_WORTH,
          card({ id: 'money.unsorted', kind: 'unsorted', title: '', type: 'Attention' }),
          card({ id: 'tasks.due', kind: 'due', title: 'Tasks', module: 'Tasks' }),
        ]),
      );
    await fixture.whenStable();

    expect(tiles()).toEqual([
      'Spent this month $300.00 $33.33 under a usual month by now',
      'Net worth — Could not load this',
    ]);
    expect(root().querySelector('.stat-hint')!.classList).toContain('text-success');
    const links = Array.from(root().querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/money/net-worth']);
  });

  it('keeps the tiles and asks for a new answer after a data change', async () => {
    http.expectOne('/api/today').flush(answer([SPENT]));
    await fixture.whenStable();

    TestBed.inject(DataChangesService).changed();
    TestBed.tick();
    expect(tiles()).toHaveLength(1);

    http
      .expectOne('/api/today?refresh=true')
      .flush(answer([{ ...SPENT, value: { type: 'Money', number: 350 } }]));
    await fixture.whenStable();
    expect(tiles()[0]).toContain('$350.00');
  });

  it('offers a retry when Money, or the whole answer, did not load', async () => {
    http.expectOne('/api/today').flush(answer([]));
    await fixture.whenStable();
    expect(root().textContent).toContain('Could not load the Money figures.');

    root().querySelector('button')!.click();
    TestBed.tick();
    http
      .expectOne('/api/today?refresh=true')
      .flush(null, { status: 500, statusText: 'Internal Server Error' });
    await fixture.whenStable();
    expect(root().textContent).toContain('Could not load the Money figures.');

    root().querySelector('button')!.click();
    TestBed.tick();
    http.expectOne('/api/today?refresh=true').flush(answer([SPENT]));
    await fixture.whenStable();
    expect(tiles()).toHaveLength(1);
  });
});
