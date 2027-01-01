import { CashFlowReportOutputDto } from '../../core/models/outputs/cash-flow-report-output-dto';
import { Chart } from 'chart.js';
import { ChartHelper, visibleMonthlyAverage } from './chart-helper';
import { BAR_MARKS, CHART_THEMES, cashFlowColors, valueAxis } from './chart-theme';
import { formatCompactCurrency, formatCurrency } from '../utils/format';
import { CategorizedReportOutputDto } from '../../core/models/outputs/categorized-report-output-dto';
import { categoryRefs } from '../../testing/test-categories';

const report: CategorizedReportOutputDto = {
  averageMonthlyTotal: 1200,
  categories: categoryRefs('Dining', 'Rent'),
  monthlyData: [
    { month: 'Aug 2026', total: 1200, categoryValues: { Dining: 200, Rent: 1000 } },
    { month: 'Sep 2026', total: 1100, categoryValues: { Rent: 1000, Dining: 100 } },
  ],
};
// Mid-September: August is over, September is still running.
const midSeptember = new Date(2026, 8, 15);

function fakeChart(datasets: number[][], hidden: number[] = []): Chart {
  return {
    data: {
      labels: datasets[0]?.map((_, i) => `m${i}`) ?? [],
      datasets: datasets.map((data) => ({ data })),
    },
    isDatasetVisible: (index: number) => !hidden.includes(index),
  } as unknown as Chart;
}

describe('ChartHelper', () => {
  it('builds one stacked dataset per category, filling missing months with 0', () => {
    const { chartData } = ChartHelper.generateMonthlySpendingChartConfiguration({
      ...report,
      categories: categoryRefs('Dining', 'Rent', 'Pet'),
    });

    expect(chartData.labels).toEqual(['Aug 2026', 'Sep 2026']);
    expect(chartData.datasets.map((d) => d.label)).toEqual(['Dining', 'Rent', 'Pet']);
    // Each category's own colour, from the report.
    expect(chartData.datasets.map((d) => d.backgroundColor)).toEqual([
      '#1F76B5',
      '#E277C3',
      '#8C564B',
    ]);
    expect(chartData.datasets[0].data).toEqual([200, 100]);
    expect(chartData.datasets[2].data).toEqual([0, 0]);
  });

  function averageLine(now: Date): number {
    const { chartOptions } = ChartHelper.generateMonthlySpendingChartConfiguration(
      report,
      undefined,
      now,
    );
    const annotations = chartOptions?.plugins?.annotation?.annotations as Record<
      string,
      { yMin: number }
    >;
    return annotations['avgLine'].yMin;
  }

  it('places the average line at the mean of the finished months', () => {
    expect(averageLine(midSeptember)).toBe(1200);
    // Once September is over too, it counts.
    expect(averageLine(new Date(2026, 9, 2))).toBe(1150);
  });

  it('uses the first month for the doughnut chart', () => {
    const { chartData } = ChartHelper.generateDoughnutChartConfiguration(report);

    expect(chartData.labels).toEqual(['Dining', 'Rent']);
    expect(chartData.datasets[0].data).toEqual([200, 1000]);
  });

  it('handles a report with no months', () => {
    const { chartData } = ChartHelper.generateDoughnutChartConfiguration({
      categories: categoryRefs('Rent'),
      monthlyData: [],
      averageMonthlyTotal: 0,
    });

    expect(chartData.datasets[0].data).toEqual([]);
  });

  it('leaves out a category whose refunds outweigh its spending, keeping the net in the middle', () => {
    const { chartData, chartPlugins } = ChartHelper.generateDoughnutChartConfiguration({
      categories: categoryRefs('Groceries', 'Clothing'),
      monthlyData: [
        { month: 'Oct 2026', total: 100, categoryValues: { Groceries: 300, Clothing: -200 } },
      ],
      averageMonthlyTotal: 0,
    });
    const texts: string[] = [];
    const ctx = {
      save: () => undefined,
      restore: () => undefined,
      fillText: (t: string) => texts.push(t),
    };
    const draw = chartPlugins[0].afterDatasetsDraw as unknown as (chart: unknown) => void;
    draw({ ctx, chartArea: { left: 0, right: 180, top: 0, bottom: 180 } });

    expect(chartData.labels).toEqual(['Groceries']);
    expect(chartData.datasets[0].data).toEqual([300]);
    expect(texts[0]).toBe('$100.00');
  });
});

describe('cash-flow chart', () => {
  const cashFlow: CashFlowReportOutputDto = {
    months: [
      {
        month: 'Aug 2026',
        income: 5000,
        spending: 3200,
        net: 1800,
        savingsChange: 1000,
        invested: 300,
      },
      {
        month: 'Sep 2026',
        income: 2500,
        spending: 3000,
        net: -500,
        savingsChange: -200,
        invested: 0,
      },
    ],
    averageMonthlyIncome: 5000,
    averageMonthlySpending: 3200,
    averageMonthlyNet: 1800,
    averageMonthlySavingsChange: 1000,
    averagedMonths: 1,
    averagesIncludeCurrentMonth: false,
  };

  it('puts income, spending and what was left over side by side per month', () => {
    const { chartData, chartOptions } = ChartHelper.generateCashFlowChartConfiguration(cashFlow);

    expect(chartData.labels).toEqual(['Aug 2026', 'Sep 2026']);
    expect(chartData.datasets.map((d) => [d.label, d.data])).toEqual([
      ['Income', [5000, 2500]],
      ['Spending', [3200, 3000]],
      ['Left over', [1800, -500]],
      ['Invested', [300, 0]],
      ['Savings change', [1000, -200]],
    ]);
    expect(chartOptions?.scales?.['x']?.stacked).toBeUndefined();
  });

  it('leaves the savings change and the investments out when nothing moved there', () => {
    const { chartData } = ChartHelper.generateCashFlowChartConfiguration({
      ...cashFlow,
      months: cashFlow.months.map((month) => ({ ...month, savingsChange: 0, invested: 0 })),
    });

    expect(chartData.datasets.map((d) => d.label)).toEqual(['Income', 'Spending', 'Left over']);
  });

  it('labels each bar with its amount in the tooltip', () => {
    const { chartOptions } = ChartHelper.generateCashFlowChartConfiguration(cashFlow);
    const label = chartOptions!.plugins!.tooltip!.callbacks!.label as unknown as (context: {
      dataset: { label: string };
      raw: number;
    }) => string;

    expect(label({ dataset: { label: 'Left over' }, raw: -500 })).toBe('Left over: -$500.00');
  });
});

describe('visibleMonthlyAverage', () => {
  it('averages only visible datasets over the given months', () => {
    const chart = fakeChart(
      [
        [200, 100, 30],
        [1000, 1000, 0],
      ],
      [1],
    );

    expect(visibleMonthlyAverage(chart, [0, 1])).toBe(150);
    expect(visibleMonthlyAverage(chart, [0, 1, 2])).toBe(110);
  });

  it('returns 0 when there are no months', () => {
    expect(visibleMonthlyAverage(fakeChart([]), [])).toBe(0);
  });
});

describe('chart style', () => {
  const theme = CHART_THEMES.light;

  it('draws thin bars, rounded at the end that shows the value', () => {
    expect(BAR_MARKS).toEqual({ borderRadius: 4, borderSkipped: 'start', maxBarThickness: 24 });
    const { chartData } = ChartHelper.generateCashFlowChartConfiguration({
      months: [{ month: 'Aug 2026', income: 1, spending: 1, net: 0, savingsChange: 0 }],
      averageMonthlyIncome: 0,
      averageMonthlySpending: 0,
      averageMonthlyNet: 0,
      averageMonthlySavingsChange: 0,
      averagedMonths: 1,
      averagesIncludeCurrentMonth: false,
    });

    expect(chartData.datasets[0]).toEqual(expect.objectContaining(BAR_MARKS));
  });

  it('separates stacked segments with the surface, and rounds them all', () => {
    const { chartData } = ChartHelper.generateMonthlySpendingChartConfiguration(report);

    expect(chartData.datasets[0]).toEqual(
      expect.objectContaining({ borderWidth: 2, borderColor: theme.surface, borderSkipped: false }),
    );
  });

  it('keeps the grid to recessive hairlines, with the zero line stronger and compact ticks', () => {
    const axis = valueAxis(theme);
    const gridColor = axis.grid.color;

    expect([axis.border.display, axis.grid.lineWidth, axis.grid.drawTicks]).toEqual([
      false,
      1,
      false,
    ]);
    expect([gridColor({ tick: { value: 0 } }), gridColor({ tick: { value: 500 } })]).toEqual([
      theme.axis,
      theme.grid,
    ]);
    expect(axis.ticks.callback(5000)).toBe('$5K');
    expect(formatCompactCurrency(1250)).toBe('$1.3K');
  });

  it('lists a month’s categories largest first in one tooltip, with the total', () => {
    const { chartOptions } = ChartHelper.generateMonthlySpendingChartConfiguration(report);
    const tooltip = chartOptions!.plugins!.tooltip!;
    // The callbacks are typed with a `this`: plain functions are enough here.
    const itemSort = tooltip.itemSort as unknown as (a: unknown, b: unknown) => number;
    const filter = tooltip.filter as unknown as (item: unknown) => boolean;
    const footer = tooltip.callbacks!.footer as unknown as (items: unknown[]) => string;
    const item = (raw: number) => ({ raw, dataset: { label: 'Dining' } });

    expect([tooltip.mode, tooltip.intersect]).toEqual(['index', false]);
    expect(itemSort(item(10), item(30))).toBeGreaterThan(0);
    expect(filter(item(0))).toBe(false);
    expect(filter(item(5))).toBe(true);
    expect(footer([item(10), item(30)])).toBe('Total: $40.00');
    // A click still lands on the segment under the pointer, not the whole month.
    expect(chartOptions!.interaction).toEqual({ mode: 'nearest', intersect: true });
  });

  it('gives the income and spending bars validated colours for the mode, in a fixed order', () => {
    // Hearth: sage, terracotta, slate blue, ochre and plum; each at least 3:1 against its surface.
    expect(cashFlowColors(CHART_THEMES.light)).toEqual({
      income: '#5f8f5a',
      spending: '#c2643c',
      net: '#3f6f8f',
      invested: '#b08a2e',
      savings: '#a35d84',
    });
    expect(cashFlowColors(CHART_THEMES.dark)).toEqual({
      income: '#86b37f',
      spending: '#e0805a',
      net: '#6f9cbc',
      invested: '#b8923a',
      savings: '#c987ab',
    });
  });

  it('puts the total in the middle of the doughnut', () => {
    const { chartOptions, chartPlugins } = ChartHelper.generateDoughnutChartConfiguration(report);
    const texts: string[] = [];
    const ctx = {
      save: () => undefined,
      restore: () => undefined,
      fillText: (text: string) => texts.push(text),
    };

    const draw = chartPlugins[0].afterDatasetsDraw as unknown as (chart: unknown) => void;
    draw({ ctx, chartArea: { left: 0, right: 180, top: 0, bottom: 180 } });

    expect(chartOptions!.cutout).toBe('74%');
    expect(texts).toEqual(['$1,200.00', 'this month']);
  });
});

describe('formatCurrency', () => {
  it('formats as Canadian dollars', () => {
    expect(formatCurrency(1234.5)).toBe('$1,234.50');
  });

  it('hands a clicked bar segment on as its category and month, and a slice as its category', () => {
    const picked: string[] = [];
    const monthly = ChartHelper.generateMonthlySpendingChartConfiguration(
      report,
      undefined,
      midSeptember,
      (category, month) => picked.push(`${category.name} ${month}`),
    );
    const doughnut = ChartHelper.generateDoughnutChartConfiguration(report, undefined, (category) =>
      picked.push(category.name),
    );
    type Click = (event: unknown, elements: { datasetIndex: number; index: number }[]) => void;

    (monthly.chartOptions!.onClick as Click)({}, [{ datasetIndex: 1, index: 0 }]);
    (doughnut.chartOptions!.onClick as Click)({}, [{ datasetIndex: 0, index: 0 }]);

    expect(picked).toEqual(['Rent Aug 2026', 'Dining']);
  });

  it('is not clickable without somewhere to go', () => {
    expect(
      ChartHelper.generateDoughnutChartConfiguration(report).chartOptions!.onClick,
    ).toBeUndefined();
  });
});
