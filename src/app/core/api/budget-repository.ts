import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api-config';
import { BudgetInputDto } from '../models/inputs/budget-input-dto';
import { BudgetFilterInputDto } from '../models/inputs/budget-filter-input-dto';
import { BudgetOutputDto } from '../models/outputs/budget-output-dto';
import { PaginatedResult } from '../models/outputs/paginated-result-output-dto';

@Injectable({
  providedIn: 'root',
})
export class BudgetRepository {
  private readonly http = inject(HttpClient);
  private readonly baseUrl: string = `${API_BASE_URL}/Budget`;

  create(budgetDto: BudgetInputDto): Observable<void> {
    return this.http.post<void>(this.baseUrl, budgetDto);
  }

  update(id: string, budgetDto: BudgetInputDto): Observable<void> {
    return this.http.put<void>(`${this.baseUrl}/${id}`, budgetDto);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  filter(filterDto: BudgetFilterInputDto): Observable<PaginatedResult<BudgetOutputDto>> {
    return this.http.post<PaginatedResult<BudgetOutputDto>>(`${this.baseUrl}/Filter`, filterDto);
  }
}
