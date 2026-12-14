import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api-config';
import {
  GicCashOutInputDto,
  GicInputDto,
  GicLadderPreviewInputDto,
} from '../models/inputs/gic-input-dto';
import {
  GicEvent,
  GicInsuranceReport,
  GicLadderPreview,
  GicLadderReport,
  GicOutputDto,
  GicReturnsReport,
  GicTaxReport,
} from '../models/outputs/gic-output-dto';

/** GICs (Finance module): the certificates, the ladder they make, and a ladder to try before buying. */
@Injectable({
  providedIn: 'root',
})
export class GicRepository {
  private readonly http = inject(HttpClient);
  private readonly baseUrl: string = `${API_BASE_URL}/Gics`;

  /** Every GIC, matured ones included, by maturity date, with its amounts today. */
  getAll(): Observable<GicOutputDto[]> {
    return this.http.get<GicOutputDto[]>(this.baseUrl);
  }

  create(gic: GicInputDto): Observable<GicOutputDto> {
    return this.http.post<GicOutputDto>(this.baseUrl, gic);
  }

  update(id: string, gic: GicInputDto): Observable<GicOutputDto> {
    return this.http.put<GicOutputDto>(`${this.baseUrl}/${id}`, gic);
  }

  /** Adds the GIC that renews this one. It starts on the maturity date of this one, or later. */
  renew(id: string, gic: GicInputDto): Observable<GicOutputDto> {
    return this.http.post<GicOutputDto>(`${this.baseUrl}/${id}/renew`, gic);
  }

  /** Records that a cashable GIC was cashed before its maturity (default: today). */
  cashOut(id: string, cashOut: GicCashOutInputDto = {}): Observable<GicOutputDto> {
    return this.http.post<GicOutputDto>(`${this.baseUrl}/${id}/cash-out`, cashOut);
  }

  /** Takes the cash out back: the GIC runs to its maturity date again. */
  undoCashOut(id: string): Observable<GicOutputDto> {
    return this.http.delete<GicOutputDto>(`${this.baseUrl}/${id}/cash-out`);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  /** The GICs that are not matured, as a ladder. */
  getLadder(): Observable<GicLadderReport> {
    return this.http.get<GicLadderReport>(`${API_BASE_URL}/Reports/gic-ladder`);
  }

  /** What the issuers pay in the next twelve months, from today: interest payments and maturities, by day. */
  getComingEvents(): Observable<GicEvent[]> {
    return this.http.get<GicEvent[]>(`${API_BASE_URL}/Reports/gic-events`);
  }

  /** The GIC interest that is income of a year (default: this year). */
  getTax(year?: number): Observable<GicTaxReport> {
    const params = year === undefined ? undefined : { year };
    return this.http.get<GicTaxReport>(`${API_BASE_URL}/Reports/gic-tax`, { params });
  }

  /** What the GICs that are bought earned a year (XIRR), before and after inflation. */
  getReturns(): Observable<GicReturnsReport> {
    return this.http.get<GicReturnsReport>(`${API_BASE_URL}/Reports/gic-returns`);
  }

  getInsurance(): Observable<GicInsuranceReport> {
    return this.http.get<GicInsuranceReport>(`${API_BASE_URL}/Reports/gic-insurance`);
  }

  /** Calculates a ladder; nothing is stored. A read-only user can call it. */
  previewLadder(ladder: GicLadderPreviewInputDto): Observable<GicLadderPreview> {
    return this.http.post<GicLadderPreview>(`${this.baseUrl}/ladder-preview`, ladder);
  }
}
