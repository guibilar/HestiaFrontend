import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { MoneyLayoutComponent } from './money-layout.component';
import { StatementImportLauncher } from '../../core/data/statement-import-launcher.service';
import { AuthService } from '../../core/auth/auth.service';
import { readOnlyAuth } from '../../testing/test-auth';

describe('MoneyLayoutComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MoneyLayoutComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
  });

  it('has the finance pages as tabs, and one Setup tab for the setup pages', async () => {
    const fixture = TestBed.createComponent(MoneyLayoutComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    const groups = Array.from(root.querySelectorAll('.money-group:has(ul)')).map((group) => [
      group.querySelector('.money-group-label')!.textContent!.trim(),
      Array.from(group.querySelectorAll<HTMLAnchorElement>('.money-item')).map((link) => [
        link.textContent!.trim(),
        link.getAttribute('href'),
      ]),
    ]);
    expect(groups).toEqual([
      [
        'Overview',
        [
          ['Dashboard', '/money'],
          ['Net worth', '/money/net-worth'],
          ['Investments', '/money/investments'],
          ['Goals', '/money/goals'],
          ['Review', '/money/review'],
        ],
      ],
      [
        'Spending',
        [
          ['Transactions', '/money/transactions'],
          ['Budgets', '/money/budgets'],
          ['Subscriptions', '/money/subscriptions'],
        ],
      ],
    ]);
    expect(root.querySelector('[data-testid="money-setup"]')!.getAttribute('href')).toBe(
      '/money/accounts',
    );
    expect(root.querySelector('.setup-list')).toBeNull();
  });

  it('shows the four setup pages as a second row on each of them', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [MoneyLayoutComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([{ path: '**', children: [] }])],
    });
    const fixture = TestBed.createComponent(MoneyLayoutComponent);
    const root = fixture.nativeElement as HTMLElement;
    await TestBed.inject(Router).navigateByUrl('/money/rules?tab=flows#unsorted');
    await fixture.whenStable();

    expect(
      Array.from(root.querySelectorAll('.setup-item')).map((link) => link.getAttribute('href')),
    ).toEqual(['/money/accounts', '/money/categories', '/money/tags', '/money/rules']);
    expect(root.querySelector('.setup-item.active')!.textContent!.trim()).toBe('Rules');
    expect(root.querySelector('[data-testid="money-setup"]')!.classList).toContain('active');

    // On a narrow screen, the tab of the open page is in view.
    root.style.display = 'block';
    root.style.width = '360px';
    await TestBed.inject(Router).navigateByUrl('/money/subscriptions');
    await fixture.whenStable();
    expect(root.querySelector('.setup-list')).toBeNull();
    const row = root.querySelector('.money-groups')!.getBoundingClientRect();
    const tab = root.querySelector('.money-item.active')!.getBoundingClientRect();
    expect(tab.left).toBeGreaterThanOrEqual(row.left);
    expect(tab.right).toBeLessThanOrEqual(row.right);
  });

  it('opens the statement import', async () => {
    const fixture = TestBed.createComponent(MoneyLayoutComponent);
    await fixture.whenStable();

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.import-button')!
      .click();

    expect(TestBed.inject(StatementImportLauncher).isOpen()).toBe(true);
  });

  it('has no import for a read-only user', async () => {
    TestBed.overrideProvider(AuthService, { useValue: readOnlyAuth() });
    const fixture = TestBed.createComponent(MoneyLayoutComponent);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.import-button')).toBeNull();
    expect(root.querySelectorAll('.money-item').length).toBeGreaterThan(0);
  });

  it('keeps the narrow tab row inside the page: only the row scrolls sideways', async () => {
    const fixture = TestBed.createComponent(MoneyLayoutComponent);
    const root = fixture.nativeElement as HTMLElement;
    root.style.display = 'block';
    root.style.width = '360px';
    await fixture.whenStable();

    const row = root.querySelector('.money-groups')!;
    expect(row.scrollWidth).toBeGreaterThan(row.clientWidth);
    // The hidden group names (for screen readers) stay in the row; before, they made the whole page 370px wider.
    const page = document.documentElement;
    expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
  });
});
