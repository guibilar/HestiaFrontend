import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RecurringListComponent } from './recurring-list.component';
import { TEST_SUBSCRIPTIONS } from '../../testing/test-subscriptions';
import { SubscriptionListDto } from '../../core/models/outputs/subscription-output-dto';
import { AuthService } from '../../core/auth/auth.service';
import { readOnlyAuth } from '../../testing/test-auth';

describe('RecurringListComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RecurringListComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
  });

  afterEach(() => http.verify());

  /** Loads the page. A test that changes a provider does it before (the first inject fixes the providers). */
  async function load(list: SubscriptionListDto = TEST_SUBSCRIPTIONS) {
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(RecurringListComponent);
    TestBed.tick();
    http.expectOne('/api/subscriptions').flush(list);
    await fixture.whenStable();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const rowOf = (root: HTMLElement, name: string) =>
    Array.from(root.querySelectorAll('li')).find((li) => text(li).includes(name))!;
  const button = (row: Element, label: string) =>
    Array.from(row.querySelectorAll('button')).find((b) => text(b) === label)!;

  it('totals the tracked ones, and counts the ones to review', async () => {
    const { root } = await load();

    const stats = Array.from(root.querySelectorAll('app-stat-card')).map(text);
    expect(stats[0]).toContain('$18.99');
    expect(stats[0]).toContain('1 tracked subscription');
    expect(stats[1]).toContain('$227.88');
    expect(stats[2]).toContain('1');
  });

  it('groups them: to review, tracked, ignored, stopped', async () => {
    const { root } = await load();

    const headings = Array.from(root.querySelectorAll('h2')).map(text);
    expect(headings).toEqual(['To review', 'Tracked', 'Ignored', 'Stopped']);
    const netflix = text(rowOf(root, 'Netflix'));
    expect(netflix).toContain('NETFLIX.COM');
    expect(netflix).toContain('Up from $16.49');
    expect(netflix).toContain('Reminder 3 days before');
    expect(netflix).toContain('Cancel in the app');
    expect(text(rowOf(root, 'GYM'))).toContain('last May 3');
  });

  it('links each to its transactions, by merchant', async () => {
    const { root } = await load();

    const link = rowOf(root, 'Netflix').querySelector<HTMLAnchorElement>('a')!;
    expect(link.getAttribute('href')).toBe('/money/transactions?description=NETFLIX.COM');
  });

  it('tracks a new one with a name and a reminder', async () => {
    const { fixture, root } = await load();

    button(rowOf(root, 'SPOTIFY'), 'Track').click();
    await fixture.whenStable();
    const dialog = root.querySelector('app-subscription-form')!;
    const name = dialog.querySelector<HTMLInputElement>('#subscription-name')!;
    name.value = 'Spotify';
    name.dispatchEvent(new Event('input'));
    const reminder = dialog.querySelector<HTMLSelectElement>('#subscription-reminder')!;
    reminder.value = '7';
    reminder.dispatchEvent(new Event('change'));
    dialog.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));

    const put = http.expectOne('/api/subscriptions/aaaaaaaaaaaaaaaa');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({
      decision: 'Tracked',
      name: 'Spotify',
      remindDaysBefore: 7,
      notes: null,
    });
    put.flush({});
    TestBed.tick();
    http.expectOne('/api/subscriptions').flush(TEST_SUBSCRIPTIONS);
    await fixture.whenStable();
    expect(root.querySelector('app-subscription-form')).toBeNull();
  });

  it('ignores one, and puts an ignored one back to review', async () => {
    const { fixture, root } = await load();

    button(rowOf(root, 'SPOTIFY'), 'Ignore').click();
    const put = http.expectOne('/api/subscriptions/aaaaaaaaaaaaaaaa');
    expect(put.request.body.decision).toBe('Ignored');
    put.flush({});
    TestBed.tick();
    http.expectOne('/api/subscriptions').flush(TEST_SUBSCRIPTIONS);
    await fixture.whenStable();

    button(rowOf(root, 'LANDLORD'), 'Review again').click();
    const remove = http.expectOne('/api/subscriptions/cccccccccccccccc');
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null, { status: 204, statusText: 'No Content' });
    TestBed.tick();
    http.expectOne('/api/subscriptions').flush(TEST_SUBSCRIPTIONS);
  });

  it('keeps the reminder of another device in the dialog', async () => {
    const list = structuredClone(TEST_SUBSCRIPTIONS);
    list.items[1].remindDaysBefore = 5;
    const { fixture, root } = await load(list);

    button(rowOf(root, 'Netflix'), 'Edit').click();
    await fixture.whenStable();
    const reminder = root.querySelector<HTMLSelectElement>('#subscription-reminder')!;
    expect(reminder.value).toBe('5');
    expect(text(reminder)).toContain('5 days before');
  });

  it('has no buttons for a read-only user', async () => {
    TestBed.overrideProvider(AuthService, { useValue: readOnlyAuth() });
    const { root } = await load();

    expect(root.querySelectorAll('li button').length).toBe(0);
  });

  it('explains when none were found', async () => {
    const { root } = await load({ items: [], trackedMonthly: 0, trackedYearly: 0, newCount: 0 });

    expect(text(root)).toContain('No recurring payments found yet.');
  });
});
