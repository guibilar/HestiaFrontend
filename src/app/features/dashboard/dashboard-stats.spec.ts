import {
  averageCaption,
  categoryAverages,
  categoryLink,
  categoryShares,
  percentChange,
} from './dashboard-stats';
import { finishedMonths, monthIndex } from '../../shared/utils/months';
import { CategorizedReportOutputDto } from '../../core/models/outputs/categorized-report-output-dto';
import { categoryRefs } from '../../testing/test-categories';

function report(
  months: { month: string; values: Record<string, number> }[],
): CategorizedReportOutputDto {
  return {
    categories: categoryRefs(),
    averageMonthlyTotal: 0,
    monthlyData: months.map(({ month, values }) => ({
      month,
      categoryValues: values,
      total: Object.values(values).reduce((a, b) => a + b, 0),
    })),
  };
}

describe('dashboard stats', () => {
  it('reads report month labels', () => {
    expect(monthIndex('Sep 2026')).toBe(2026 * 12 + 8);
    expect(monthIndex('Jan 2027')! - monthIndex('Dec 2026')!).toBe(1);
    expect(monthIndex('Sept 2026')).toBeNull();
    expect(monthIndex('Sep')).toBeNull();
  });

  it('says which months the average covers', () => {
    const now = new Date(2026, 8, 15);

    expect(averageCaption(['Jul 2026', 'Aug 2026', 'Sep 2026'], now)).toBe(
      'Over 2 finished months',
    );
    expect(averageCaption(['Aug 2026', 'Sep 2026'], now)).toBe('Over 1 finished month');
    expect(averageCaption(['Sep 2026'], now)).toBe('This month so far');
    expect(averageCaption([], now)).toBe('No spending yet');
  });

  it('averages only months that are over, or every month in the first one', () => {
    const labels = ['Jul 2026', 'Aug 2026', 'Sep 2026', 'Oct 2026'];

    expect(finishedMonths(labels, new Date(2026, 8, 15))).toEqual([0, 1]);
    expect(finishedMonths(['Jan 2026'], new Date(2026, 0, 20))).toEqual([0]);
    expect(finishedMonths([], new Date(2026, 0, 20))).toEqual([]);
  });

  it('leaves a month dated ahead out of January’s average, as the API does', () => {
    // A rent entered ahead for March: the average of January is January's, not the two months'.
    expect(finishedMonths(['Jan 2026', 'Mar 2026'], new Date(2026, 0, 20))).toEqual([0]);
  });

  it('computes the change, or null without a baseline', () => {
    expect(percentChange(120, 100)).toBeCloseTo(20);
    expect(percentChange(50, 100)).toBeCloseTo(-50);
    expect(percentChange(50, null)).toBeNull();
    expect(percentChange(50, 0)).toBeNull();
  });

  it('ranks categories by amount with their share', () => {
    const shares = categoryShares(
      report([{ month: 'Sep 2026', values: { Dining: 25, Rent: 75, Pet: 0 } }]),
    );

    expect(shares.map((s) => [s.category, s.percent])).toEqual([
      ['Rent', 75],
      ['Dining', 25],
    ]);
  });

  it('leaves a category that was mostly returned out of the shares, so they add up to 100%', () => {
    const shares = categoryShares(
      report([{ month: 'Sep 2026', values: { Dining: 100, Shopping: -50, Groceries: 300 } }]),
    );

    expect(shares.map((s) => [s.category, s.percent])).toEqual([
      ['Groceries', 75],
      ['Dining', 25],
    ]);
  });

  it('averages each category over the finished months, next to this month so far', () => {
    const year: CategorizedReportOutputDto = {
      categories: categoryRefs('Dining', 'Groceries', 'Pet'),
      averageMonthlyTotal: 0,
      monthlyData: [
        { month: 'Jul 2026', total: 0, categoryValues: { Dining: 100, Groceries: 300 } },
        { month: 'Aug 2026', total: 0, categoryValues: { Dining: 200, Groceries: 300, Pet: 40 } },
        { month: 'Sep 2026', total: 0, categoryValues: { Dining: 375, Pet: 20 } },
      ],
    };

    expect(categoryAverages(year, new Date(2026, 8, 5))).toEqual([
      { category: 'Groceries', average: 300, thisMonth: 0, change: -100 },
      { category: 'Dining', average: 150, thisMonth: 375, change: 150 },
      { category: 'Pet', average: 20, thisMonth: 20, change: 0 },
    ]);
  });

  it('has no usual month per category while no month of the year is over (January)', () => {
    const year: CategorizedReportOutputDto = {
      categories: categoryRefs('Dining'),
      averageMonthlyTotal: 100,
      monthlyData: [{ month: 'Jan 2027', total: 100, categoryValues: { Dining: 100 } }],
    };

    expect(categoryAverages(year, new Date(2027, 0, 20))).toEqual([]);
  });

  it('has a category that only shows up this month, with nothing to compare against', () => {
    const year: CategorizedReportOutputDto = {
      categories: categoryRefs('Dining', 'Pet'),
      averageMonthlyTotal: 0,
      monthlyData: [
        { month: 'Aug 2026', total: 0, categoryValues: { Dining: 100 } },
        { month: 'Sep 2026', total: 0, categoryValues: { Dining: 100, Pet: 30 } },
      ],
    };

    expect(categoryAverages(year, new Date(2026, 8, 5)).find((r) => r.category === 'Pet')).toEqual({
      category: 'Pet',
      average: 0,
      thisMonth: 30,
      change: null,
    });
  });

  it('links to a category over time, or to one month of it week by week', () => {
    expect(categoryLink('c-dining')).toEqual({ categoryId: 'c-dining', overTime: '1' });
    expect(categoryLink('c-dining', 'Feb 2028')).toEqual({
      categoryId: 'c-dining',
      overTime: '1',
      startDate: '2028-02-01',
      endDate: '2028-02-29',
      interval: 'Week',
    });
  });
});
