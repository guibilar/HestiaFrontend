import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { API_BASE_URL } from '../../../core/api/api-config';
import { ToastService } from '../../../shared/ui/toast/toast.service';

/** The text in place of the feed token: the app never sees the token, only the server's settings have it. */
export const FEED_TOKEN_PLACEHOLDER = 'YOUR_FEED_TOKEN';

/**
 * How to see the Hestia dates in another calendar app: the address of the feed (`GET /api/calendar/feed.ics`), with
 * the feed token of the server (`HESTIA_FEED_TOKEN`) in place of the placeholder.
 */
@Component({
  selector: 'app-calendar-feed',
  template: `
    <p>
      Add the Hestia dates to Google Calendar, Apple Calendar, Outlook or Thunderbird. The app reads
      them again about every hour. Amounts are never in the feed.
    </p>
    <label for="calendar-feed-url" class="form-label">Feed address</label>
    <div class="input-group mb-2">
      <input
        id="calendar-feed-url"
        type="text"
        class="form-control font-monospace small"
        readonly
        [value]="url"
        data-testid="feed-url"
      />
      <button type="button" class="btn btn-outline-secondary" (click)="copy()">Copy</button>
    </div>
    <p class="small text-body-secondary">
      Replace <code>{{ placeholder }}</code> with the feed token of the server (<code
        >HESTIA_FEED_TOKEN</code
      >
      in its <code>.env</code> file). Keep the address private: it shows your dates without a
      sign-in.
    </p>
    <ol class="small mb-0">
      <li>Google Calendar: Other calendars, +, From URL.</li>
      <li>Apple Calendar: File, New Calendar Subscription.</li>
      <li>Outlook: Add calendar, Subscribe from web.</li>
    </ol>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarFeedComponent {
  private readonly toasts = inject(ToastService);
  private readonly document = inject(DOCUMENT);

  readonly placeholder = FEED_TOKEN_PLACEHOLDER;
  readonly url = `${this.document.location.origin}${API_BASE_URL}/calendar/feed.ics?token=${FEED_TOKEN_PLACEHOLDER}`;

  copy(): void {
    const clipboard = this.document.defaultView?.navigator.clipboard;
    if (!clipboard) {
      this.toasts.error('Could not copy. Select the address and copy it.');
      return;
    }
    clipboard.writeText(this.url).then(
      () => this.toasts.success('Copied the feed address'),
      () => this.toasts.error('Could not copy. Select the address and copy it.'),
    );
  }
}
