import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { BaseChartDirective } from 'ng2-charts';
import { ChartHelper, hasInvested, hasSavingsChange } from '../../../shared/charts/chart-helper';
import { chartTheme, cashFlowColors } from '../../../shared/charts/chart-theme';
import { ThemeService } from '../../../core/theme/theme.service';
import { CashFlowReportOutputDto } from '../../../core/models/outputs/cash-flow-report-output-dto';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';

/**
 * Income against spending, and what was left over, per month, with the monthly averages above. What was invested and
 * how the savings accounts changed are shown too, each when it has activity. Every figure is also in a table.
 */
@Component({
  selector: 'app-cash-flow',
  imports: [BaseChartDirective, MoneyPipe],
  template: `
    <dl
      class="row row-cols-2 g-2 mb-3"
      [class.row-cols-sm-3]="averages().length === 3"
      [class.row-cols-sm-4]="averages().length === 4"
      [class.row-cols-sm-5]="averages().length === 5"
    >
      @for (average of averages(); track average.label) {
        <div class="col">
          <dt class="small text-body-secondary fw-medium">
            <span class="category-dot" [style.background-color]="average.color"></span
            >{{ average.label }}
          </dt>
          <dd class="h5 fw-semibold mb-0" [class.text-danger]="average.amount < 0">
            {{ average.amount | money }}
          </dd>
        </div>
      }
    </dl>
    <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
      <div class="small text-body-secondary">
        <p class="mb-1">Averages per month · {{ caption() }}</p>
        <p class="mb-0">
          Left over is income minus spending.
          @if (withInvested()) {
            Invested is what went into investments and GICs, minus what came out.
          }
          @if (withSavings()) {
            Savings change is what went into your savings accounts, minus what came out.
          }
        </p>
      </div>
      <div class="btn-group btn-group-sm" role="group" aria-label="Show as">
        <button
          type="button"
          class="btn btn-outline-secondary"
          [class.active]="view() === 'chart'"
          [attr.aria-pressed]="view() === 'chart'"
          (click)="view.set('chart')"
        >
          Chart
        </button>
        <button
          type="button"
          class="btn btn-outline-secondary"
          [class.active]="view() === 'table'"
          [attr.aria-pressed]="view() === 'table'"
          (click)="view.set('table')"
        >
          Table
        </button>
      </div>
    </div>
    @if (view() === 'chart') {
      <div class="chart-container" style="position: relative; width: 100%; height: 20rem">
        <canvas baseChart [data]="chart().chartData" [options]="chart().chartOptions" type="bar">
        </canvas>
      </div>
    } @else {
      <div class="table-responsive">
        <table class="table table-sm align-middle mb-0">
          <caption class="visually-hidden">
            Income, spending and what was left over, per month
          </caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col" class="text-end">Income</th>
              <th scope="col" class="text-end">Spending</th>
              <th scope="col" class="text-end">Left over</th>
              @if (withInvested()) {
                <th scope="col" class="text-end">Invested</th>
              }
              @if (withSavings()) {
                <th scope="col" class="text-end">Savings change</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (month of report().months; track month.month) {
              <tr>
                <th scope="row" class="fw-medium">{{ month.month }}</th>
                <td class="text-end">{{ month.income | money }}</td>
                <td class="text-end">{{ month.spending | money }}</td>
                <td class="text-end" [class.text-danger]="month.net < 0">
                  {{ month.net | money }}
                </td>
                @if (withInvested()) {
                  <td class="text-end">{{ month.invested ?? 0 | money }}</td>
                }
                @if (withSavings()) {
                  <td class="text-end">{{ month.savingsChange | money }}</td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CashFlowComponent {
  private readonly theme = inject(ThemeService);

  readonly report = input.required<CashFlowReportOutputDto>();
  readonly view = signal<'chart' | 'table'>('chart');

  readonly withInvested = computed(() => hasInvested(this.report()));
  readonly withSavings = computed(() => hasSavingsChange(this.report()));

  private readonly colors = computed(() => cashFlowColors(chartTheme(this.theme.theme())));

  readonly averages = computed(() => {
    const report = this.report();
    const colors = this.colors();
    const averages: { label: string; amount: number; color: string }[] = [
      { label: 'Income', amount: report.averageMonthlyIncome, color: colors.income },
      { label: 'Spending', amount: report.averageMonthlySpending, color: colors.spending },
      { label: 'Left over', amount: report.averageMonthlyNet, color: colors.net },
    ];
    if (this.withInvested()) {
      averages.push({
        label: 'Invested',
        amount: report.averageMonthlyInvested ?? 0,
        color: colors.invested,
      });
    }
    if (this.withSavings()) {
      averages.push({
        label: 'Savings change',
        amount: report.averageMonthlySavingsChange,
        color: colors.savings,
      });
    }
    return averages;
  });

  /** Which months the averages are over, as the API worked them out. */
  readonly caption = computed(() => {
    const { averagedMonths, averagesIncludeCurrentMonth } = this.report();
    if (averagesIncludeCurrentMonth) return 'This month so far';
    return `Over ${averagedMonths} finished month${averagedMonths === 1 ? '' : 's'}`;
  });

  readonly chart = computed(() =>
    ChartHelper.generateCashFlowChartConfiguration(this.report(), chartTheme(this.theme.theme())),
  );
}
