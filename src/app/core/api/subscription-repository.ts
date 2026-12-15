import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api-config';
import { SubscriptionDto, SubscriptionListDto } from '../models/outputs/subscription-output-dto';
import { SubscriptionInputDto } from '../models/inputs/subscription-input-dto';

/**
 * The Subscriptions module of Hestia.Api: the recurring payments that Finance finds, and what the user decided about
 * each (track or ignore, a name, a reminder, notes). A read-only user can call `list` only (403 otherwise).
 */
@Injectable({
  providedIn: 'root',
})
export class SubscriptionRepository {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/subscriptions`;

  list(): Observable<SubscriptionListDto> {
    return this.http.get<SubscriptionListDto>(this.url);
  }

  /** Tracks or ignores a payment. 404 when Finance does not find it any more. */
  set(id: string, input: SubscriptionInputDto): Observable<SubscriptionDto> {
    return this.http.put<SubscriptionDto>(`${this.url}/${encodeURIComponent(id)}`, input);
  }

  /** Removes the decision: the payment is New again. */
  reset(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${encodeURIComponent(id)}`);
  }
}
