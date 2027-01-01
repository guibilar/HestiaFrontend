import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ModulesComponent } from './modules.component';

describe('ModulesComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ModulesComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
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
  });
});
