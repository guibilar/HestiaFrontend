import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { GicInputDto } from '../models/inputs/gic-input-dto';
import {
  GoalInputDto,
  SavingsLimitsInputDto,
  SavingsProfileInputDto,
  SavingsRatesInputDto,
} from '../models/inputs/goal-input-dto';
import { GicOutputDto } from '../models/outputs/gic-output-dto';
import {
  GoalOutputDto,
  GoalPlan,
  GoalPlanVersionDto,
  SavingsLimitsDto,
  SavingsProfileDto,
  SavingsRateOutputDto,
} from '../models/outputs/goal-output-dto';
import { API_BASE_URL } from './api-config';

/** Savings goals (Finance module): their GIC plans, and the rates, the tax profile and the limits of the plans. */
@Injectable({ providedIn: 'root' })
export class GoalRepository {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${API_BASE_URL}/Goals`;

  /** By purchase date, archived ones too. */
  getAll(): Observable<GoalOutputDto[]> {
    return this.http.get<GoalOutputDto[]>(this.baseUrl);
  }

  create(goal: GoalInputDto): Observable<GoalOutputDto> {
    return this.http.post<GoalOutputDto>(this.baseUrl, goal);
  }

  update(id: string, goal: GoalInputDto): Observable<GoalOutputDto> {
    return this.http.put<GoalOutputDto>(`${this.baseUrl}/${id}`, goal);
  }

  getPlan(id: string): Observable<GoalPlan> {
    return this.http.get<GoalPlan>(`${this.baseUrl}/${id}/plan`);
  }

  /** Newest first. */
  getVersions(id: string): Observable<GoalPlanVersionDto[]> {
    return this.http.get<GoalPlanVersionDto[]>(`${this.baseUrl}/${id}/versions`);
  }

  getVersion(id: string, versionId: string): Observable<GoalPlan> {
    return this.http.get<GoalPlan>(`${this.baseUrl}/${id}/versions/${versionId}`);
  }

  /** Records a GIC that was bought for the goal. */
  addGic(id: string, gic: GicInputDto): Observable<GicOutputDto> {
    return this.http.post<GicOutputDto>(`${this.baseUrl}/${id}/gics`, gic);
  }

  /** Counts a GIC for a goal, or takes it off its goal (null). */
  setGoalOfGic(gicId: string, goalId: string | null): Observable<GicOutputDto> {
    return this.http.put<GicOutputDto>(`${API_BASE_URL}/Gics/${gicId}/goal`, { goalId });
  }

  /** The newest rate of each bank and term. */
  getRates(): Observable<SavingsRateOutputDto[]> {
    return this.http.get<SavingsRateOutputDto[]>(`${API_BASE_URL}/SavingsRates`);
  }

  saveRates(rates: SavingsRatesInputDto): Observable<SavingsRateOutputDto[]> {
    return this.http.put<SavingsRateOutputDto[]>(`${API_BASE_URL}/SavingsRates`, rates);
  }

  deleteRate(id: string): Observable<void> {
    return this.http.delete<void>(`${API_BASE_URL}/SavingsRates/${id}`);
  }

  getProfile(): Observable<SavingsProfileDto> {
    return this.http.get<SavingsProfileDto>(`${API_BASE_URL}/SavingsProfile`);
  }

  saveProfile(profile: SavingsProfileInputDto): Observable<SavingsProfileDto> {
    return this.http.put<SavingsProfileDto>(`${API_BASE_URL}/SavingsProfile`, profile);
  }

  getLimits(): Observable<SavingsLimitsDto[]> {
    return this.http.get<SavingsLimitsDto[]>(`${API_BASE_URL}/SavingsLimits`);
  }

  saveLimits(year: number, limits: SavingsLimitsInputDto): Observable<SavingsLimitsDto> {
    return this.http.put<SavingsLimitsDto>(`${API_BASE_URL}/SavingsLimits/${year}`, limits);
  }
}
