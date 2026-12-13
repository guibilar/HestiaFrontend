import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api-config';
import { InflationReport, PriceIndexMonth } from '../models/outputs/inflation-output-dto';

/** The CPI of Canada (Finance module): from the Bank of Canada each day, and months entered by hand. */
@Injectable({
  providedIn: 'root',
})
export class InflationRepository {
  private readonly http = inject(HttpClient);
  private readonly baseUrl: string = `${API_BASE_URL}/Inflation`;

  get(): Observable<InflationReport> {
    return this.http.get<InflationReport>(this.baseUrl);
  }

  /** Reads the Bank of Canada now. A failed read answers 200 with `lastError`. */
  refresh(): Observable<InflationReport> {
    return this.http.post<InflationReport>(`${this.baseUrl}/refresh`, null);
  }

  /** Enters the CPI of a month ("2026-11-01") that the bank has not published. */
  set(month: string, value: number): Observable<PriceIndexMonth> {
    return this.http.put<PriceIndexMonth>(`${this.baseUrl}/${month}`, { value });
  }

  /** Deletes a value entered by hand. */
  delete(month: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${month}`);
  }
}
