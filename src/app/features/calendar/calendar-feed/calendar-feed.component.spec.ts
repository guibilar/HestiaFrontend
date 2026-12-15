import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CalendarFeedComponent, FEED_TOKEN_PLACEHOLDER } from './calendar-feed.component';

describe('CalendarFeedComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CalendarFeedComponent],
      providers: [provideZonelessChangeDetection()],
    });
  });

  it('shows the feed address of this host, with a place for the token', async () => {
    const fixture = TestBed.createComponent(CalendarFeedComponent);
    await fixture.whenStable();

    const url = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '[data-testid="feed-url"]',
    )!;
    expect(url.value).toBe(
      `${location.origin}/api/calendar/feed.ics?token=${FEED_TOKEN_PLACEHOLDER}`,
    );
  });
});
