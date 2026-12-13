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

/** January 1 of each year after `from` up to `to`: the ticks of the time axis. */
export function yearTicks(from: number, to: number): number[] {
  const ticks: number[] = [];
  for (let year = new Date(from).getUTCFullYear() + 1; Date.UTC(year, 0, 1) <= to; year++) {
    ticks.push(Date.UTC(year, 0, 1));
  }
  return ticks;
}

/** The labels are beside the bars: a long name must not take the room of the bars. The tooltip has the whole name. */
const MAX_ISSUER_IN_LABEL = 24;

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
        x: {
          type: 'linear',
          min: from,
          max: to,
          border: { display: false },
          grid: { color: theme.grid, drawTicks: false },
          afterBuildTicks: (axis) => {
            axis.ticks = yearTicks(from, to).map((value) => ({ value }));
          },
          ticks: {
            color: theme.muted,
            padding: 8,
            callback: (value) => String(new Date(Number(value)).getUTCFullYear()),
          },
        },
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
