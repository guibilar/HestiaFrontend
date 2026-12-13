import { CHART_THEMES } from '../../shared/charts/chart-theme';
import {
  dayToTime,
  gicLadderChart,
  gicYearsChart,
  tickLabel,
  timeTicks,
  yearTicks,
} from './gic-charts';
import { gic } from './gic.fixture';

describe('gic charts', () => {
  const rungs = [
    gic({
      id: 'g2',
      issuer: 'Oaken',
      rate: 4.25,
      startDate: '2026-11-01',
      maturityDate: '2027-11-01',
    }),
    gic(),
  ];

  it('draws one bar per GIC from its start to its maturity', () => {
    const chart = gicLadderChart(rungs, '2026-10-15', CHART_THEMES.light);

    expect(chart.data.labels).toEqual(['Oaken · 4.25%', 'EQ Bank · 5%']);
    expect(chart.data.datasets[0].data).toEqual([
      [dayToTime('2026-11-01'), dayToTime('2027-11-01')],
      [dayToTime('2026-01-01'), dayToTime('2029-01-01')],
    ]);
    // The axis runs from the first start to the last maturity.
    const x = chart.options!.scales!['x'] as { min: number; max: number };
    expect([x.min, x.max]).toEqual([dayToTime('2026-01-01'), dayToTime('2029-01-01')]);
  });

  it('says the dates and the amounts of a GIC in the tooltip', () => {
    const chart = gicLadderChart(rungs, '2026-10-15', CHART_THEMES.light);
    const callbacks = chart.options!.plugins!.tooltip!.callbacks!;
    const label = callbacks.label as unknown as (item: { dataIndex: number }) => string;
    const footer = callbacks.footer as unknown as (items: { dataIndex: number }[]) => string[];

    expect(label({ dataIndex: 1 })).toBe('Jan 1, 2026 to Jan 1, 2029');
    expect(footer([{ dataIndex: 1 }])).toEqual(['Principal $10,000.00', 'At maturity $11,576.25']);
  });

  it('cuts a long issuer in the label, and keeps the whole name in the tooltip', () => {
    const issuer = 'The First Very Long Named Credit Union of the North';
    const chart = gicLadderChart([gic({ issuer })], '2026-10-15', CHART_THEMES.light);
    const title = chart.options!.plugins!.tooltip!.callbacks!.title as unknown as (
      items: { dataIndex: number }[],
    ) => string;

    expect(chart.data.labels).toEqual(['The First Very Long Nam… · 5%']);
    expect(title([{ dataIndex: 0 }])).toBe(issuer);
  });

  it('gives a ladder of more than ten rungs a second time axis at its top', () => {
    const many = Array.from({ length: 11 }, (_, i) => gic({ id: `g${i}` }));

    const long = gicLadderChart(many, '2026-10-15', CHART_THEMES.light).options!.scales!;
    const short = gicLadderChart(many.slice(0, 10), '2026-10-15', CHART_THEMES.light).options!
      .scales!;

    expect((long['xTop'] as { position: string }).position).toBe('top');
    expect((long['xTop'] as { min: number }).min).toBe((long['x'] as { min: number }).min);
    expect(short['xTop']).toBeUndefined();
  });

  it('starts the axis today when every GIC starts later', () => {
    const chart = gicLadderChart([rungs[0]], '2026-10-15', CHART_THEMES.light);

    expect((chart.options!.scales!['x'] as { min: number }).min).toBe(dayToTime('2026-10-15'));
  });

  it('puts a tick on January 1 of each year', () => {
    const ticks = yearTicks(dayToTime('2026-10-15'), dayToTime('2029-01-01'));

    expect(ticks.map((t) => new Date(t).toISOString().slice(0, 10))).toEqual([
      '2027-01-01',
      '2028-01-01',
      '2029-01-01',
    ]);
  });

  it('puts a tick on each month of a ladder of some months, and on each third month up to two years', () => {
    const days = (ticks: number[]) => ticks.map((t) => new Date(t).toISOString().slice(0, 10));

    const months = timeTicks(dayToTime('2026-12-01'), dayToTime('2027-03-15'));
    expect(days(months)).toEqual(['2027-01-01', '2027-02-01', '2027-03-01']);
    expect(months.map((t) => tickLabel(t, true))).toEqual(['Jan 2027', 'Feb', 'Mar']);

    const quarters = timeTicks(dayToTime('2026-11-10'), dayToTime('2028-06-01'));
    expect(days(quarters)).toEqual([
      '2027-01-01',
      '2027-04-01',
      '2027-07-01',
      '2027-10-01',
      '2028-01-01',
      '2028-04-01',
    ]);

    // More than two years: one tick a year.
    const years = timeTicks(dayToTime('2026-01-01'), dayToTime('2029-01-01'));
    expect(years.map((t) => tickLabel(t, false))).toEqual(['2027', '2028', '2029']);
  });

  it('charts what matures in each year, also a year with nothing', () => {
    const chart = gicYearsChart(
      [
        { year: 2027, count: 2, principal: 3000, maturityValue: 3110 },
        { year: 2028, count: 0, principal: 0, maturityValue: 0 },
        { year: 2029, count: 1, principal: 10000, maturityValue: 11576.25 },
      ],
      CHART_THEMES.light,
    );
    const footer = chart.options!.plugins!.tooltip!.callbacks!.footer as unknown as (
      items: { dataIndex: number }[],
    ) => string;

    expect(chart.data.labels).toEqual(['2027', '2028', '2029']);
    expect(chart.data.datasets[0].data).toEqual([3110, 0, 11576.25]);
    expect(footer([{ dataIndex: 0 }])).toBe('2 GICs · principal $3,000.00');
    expect(footer([{ dataIndex: 2 }])).toBe('1 GIC · principal $10,000.00');
  });
});
