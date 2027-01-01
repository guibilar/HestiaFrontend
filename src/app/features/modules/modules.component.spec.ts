import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TaskCountsService } from '../../core/data/task-counts.service';
import { AccountActionsService } from '../../core/auth/account-actions.service';
import { ModulesComponent } from './modules.component';

describe('ModulesComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ModulesComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TaskCountsService, useValue: { overdue: signal(2) } },
      ],
    });
  });

  it('opens every module: Money, Documents, Tasks, Home, People and Journal', async () => {
    const fixture = TestBed.createComponent(ModulesComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    const money = root.querySelector<HTMLAnchorElement>('a[data-module="money"]')!;
    expect(money.getAttribute('href')).toBe('/money');
    const documents = root.querySelector<HTMLAnchorElement>('a[data-module="documents"]')!;
    expect(documents.getAttribute('href')).toBe('/documents');
    const tasks = root.querySelector<HTMLAnchorElement>('a[data-module="tasks"]')!;
    expect(tasks.getAttribute('href')).toBe('/tasks');
    const home = root.querySelector<HTMLAnchorElement>('a[data-module="home"]')!;
    expect(home.getAttribute('href')).toBe('/home');
    const people = root.querySelector<HTMLAnchorElement>('a[data-module="people"]')!;
    expect(people.getAttribute('href')).toBe('/people');

    const journal = root.querySelector<HTMLAnchorElement>('a[data-module="journal"]')!;
    expect(journal.getAttribute('href')).toBe('/journal');
    // Calendar is in the main menu; the Timeline is below the modules.
    expect(root.querySelector('a[data-module="calendar"]')).toBeNull();
    expect(root.querySelector('[data-testid="timeline"]')!.getAttribute('href')).toBe('/timeline');
    expect(tasks.querySelector('[data-testid="overdue-badge"]')!.textContent).toBe('2 overdue');
  });

  it('has the account actions, for small screens without a sidebar', async () => {
    const fixture = TestBed.createComponent(ModulesComponent);
    await fixture.whenStable();
    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        '[data-testid="account"] button',
      ),
    );

    expect(buttons.slice(1).map((button) => button.textContent!.trim())).toEqual(
      TestBed.inject(AccountActionsService)
        .actions()
        .map((action) => action.label),
    );
    buttons.find((button) => button.textContent!.includes('Change password'))!.click();
    expect(TestBed.inject(AccountActionsService).changingPassword()).toBe(true);
  });
});
