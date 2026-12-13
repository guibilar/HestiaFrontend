import { ChartConfiguration } from 'chart.js';
import { GicLadderYear, GicOutputDto } from '../../core/models/outputs/gic-output-dto';
import {
  BAR_MARKS,
  ChartTheme,
  categoryAxis,
  tooltipStyle,
  valueAxis,
} from '../../shared/charts/chart-theme';
import { formatCurrency, formatDay } from '../../shared/utils/format';
import { formatRate } from '../../shared/utils/gic-labels';

/** A calendar day ("2026-10-15") as milliseconds at midnight UTC: the position on the time axis of the ladder. */
export function dayToTime(day: string): number {
  return Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
}

/** January 1 of each year after `from` up to `to`: the ticks of the time axis of a long ladder. */
export function yearTicks(from: number, to: number): number[] {
  const ticks: number[] = [];
  for (let year = new Date(from).getUTCFullYear() + 1; Date.UTC(year, 0, 1) <= to; year++) {
    ticks.push(Date.UTC(year, 0, 1));
  }
  return ticks;
}

const DAY_MS = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * The ticks of the time axis. A ladder of more than two years gets one tick a year. A shorter one would get one
 * tick or none, so it gets the first day of a month: each month up to a year, each third month above.
 */
export function timeTicks(from: number, to: number): number[] {
  if (to - from > 2 * 366 * DAY_MS) return yearTicks(from, to);
  const step = to - from > 366 * DAY_MS ? 3 : 1;
  const start = new Date(from);
  const ticks: number[] = [];
  for (let month = start.getUTCMonth() + 1; ; month++) {
    const tick = Date.UTC(start.getUTCFullYear(), month, 1);
    if (tick > to) break;
    if (new Date(tick).getUTCMonth() % step === 0) ticks.push(tick);
  }
  return ticks;
}

/** "2027" on January 1 of a ladder with year ticks; "Jan 2027" or "Mar" with month ticks. */
export function tickLabel(tick: number, monthly: boolean): string {
  const date = new Date(tick);
  if (!monthly) return String(date.getUTCFullYear());
  const month = MONTHS[date.getUTCMonth()];
  return date.getUTCMonth() === 0 ? `${month} ${date.getUTCFullYear()}` : month;
}

/** The labels are beside the bars: a long name must not take the room of the bars. The tooltip has the whole name. */
const MAX_ISSUER_IN_LABEL = 24;
/** Above this number of rungs, the ladder gets a second time axis at its top. */
const MANY_RUNGS = 10;

function shortIssuer(issuer: string): string {
  return issuer.length > MAX_ISSUER_IN_LABEL
    ? `${issuer.slice(0, MAX_ISSUER_IN_LABEL - 1).trimEnd()}…`
    : issuer;
}

/**
 * The ladder: one horizontal bar per GIC from its start to its maturity, the first maturity at the top. The axis
 * starts at the earlier of today and the first start, so the part of each term that is over shows.
 */
export function gicLadderChart(
  rungs: GicOutputDto[],
  asOf: string,
  theme: ChartTheme,
): ChartConfiguration<'bar'> {
  const today = dayToTime(asOf);
  const from = Math.min(today, ...rungs.map((r) => dayToTime(r.startDate)));
  const to = Math.max(today, ...rungs.map((r) => dayToTime(r.maturityDate)));
  const ticks = timeTicks(from, to);
  // Month ticks are not all on January 1.
  const monthly = ticks.some((tick) => new Date(tick).getUTCMonth() !== 0) || ticks.length < 2;
  const timeAxis = (position: 'top' | 'bottom') =>
    ({
      position,
      type: 'linear',
      min: from,
      max: to,
      border: { display: false },
      grid: { color: theme.grid, drawTicks: false },
      afterBuildTicks: (axis: { ticks: { value: number }[] }) => {
        axis.ticks = ticks.map((value) => ({ value }));
      },
      ticks: {
        color: theme.muted,
        padding: 8,
        callback: (value: string | number) => tickLabel(Number(value), monthly),
      },
    }) as const;
  return {
    type: 'bar',
    data: {
      labels: rungs.map((r) => `${shortIssuer(r.issuer)} · ${formatRate(r.rate)}`),
      datasets: [
        {
          label: 'Term',
          // A floating bar: [start, end].
          data: rungs.map((r) => [dayToTime(r.startDate), dayToTime(r.maturityDate)]) as never,
          backgroundColor: theme.series.blue,
          ...BAR_MARKS,
          borderSkipped: false,
        },
      ],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          ...tooltipStyle(theme),
          callbacks: {
            title: (items) => rungs[items[0]?.dataIndex ?? 0]?.issuer ?? '',
            label: (item) => {
              const rung = rungs[item.dataIndex];
              return rung ? `${formatDay(rung.startDate)} to ${formatDay(rung.maturityDate)}` : '';
            },
            footer: (items) => {
              const rung = rungs[items[0]?.dataIndex ?? 0];
              if (!rung) return '';
              return [
                `Principal ${formatCurrency(rung.principal)}`,
                `At maturity ${formatCurrency(rung.maturityValue)}`,
              ];
            },
          },
        },
      },
      scales: {
        x: timeAxis('bottom'),
        // A long ladder is higher than the screen: the dates are at its top too.
        ...(rungs.length > MANY_RUNGS ? { xTop: timeAxis('top') } : {}),
        y: categoryAxis(theme),
      },
    },
  };
}

/** What comes back in each year: a bar per year, with the number of GICs in the tooltip. */
export function gicYearsChart(
  years: GicLadderYear[],
  theme: ChartTheme,
): ChartConfiguration<'bar'> {
  return {
    type: 'bar',
    data: {
      labels: years.map((y) => String(y.year)),
      datasets: [
        {
          label: 'Matures',
          data: years.map((y) => y.maturityValue),
          backgroundColor: theme.series.aqua,
          ...BAR_MARKS,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          ...tooltipStyle(theme),
          callbacks: {
            label: (item) => `Matures ${formatCurrency(Number(item.raw))}`,
            footer: (items) => {
              const year = years[items[0]?.dataIndex ?? 0];
              if (!year) return '';
              return `${year.count} ${year.count === 1 ? 'GIC' : 'GICs'} · principal ${formatCurrency(year.principal)}`;
            },
          },
        },
      },
      scales: { x: categoryAxis(theme), y: valueAxis(theme) },
    },
  };
}
