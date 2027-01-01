import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api-config';
import { AlertListDto } from '../models/outputs/alert-output-dto';

/** The Alerts API of Hestia.Api: the open "Needs attention" items of all modules. */
@Injectable({
  providedIn: 'root',
})
export class AlertRepository {
  private readonly http = inject(HttpClient);
  private readonly url = `${API_BASE_URL}/alerts`;

  /**
   * The open alerts. With `refresh`, the server checks its rules first (it waits at most 10 seconds), for example
   * after a data change from this app. `order`: most severe first (the server's default), or `module`, the Today
   * order (T74).
   */
  get(refresh = false, order: 'severity' | 'module' = 'severity'): Observable<AlertListDto> {
    let params = new HttpParams();
    if (refresh) params = params.set('refresh', 'true');
    if (order === 'module') params = params.set('order', 'module');
    return this.http.get<AlertListDto>(this.url, { params });
  }

  /** Dismisses an alert: no list and no push shows it until there is news about it. */
  dismiss(alertId: string): Observable<void> {
    return this.http.post<void>(`${this.url}/${alertId}/dismiss`, null);
  }

  /** Takes a dismissal back. */
  restore(alertId: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${alertId}/dismiss`);
  }

  /**
   * Sends one test push notification through the server's ntfy topic. 400 when push is off on the server, or when
   * ntfy refused it (the reason is in the problem details).
   */
  sendTestPush(): Observable<void> {
    return this.http.post<void>(`${this.url}/push/test`, null);
  }
}
