import { formatRate, formatTimeLeft } from './gic-labels';

describe('gic labels', () => {
  it('formats a rate without the zeros at its end', () => {
    expect([formatRate(4), formatRate(4.25), formatRate(4.333)]).toEqual(['4%', '4.25%', '4.333%']);
  });

  it('says about how long a number of days is', () => {
    expect([1, 45, 150, 365, 400, 602, 730, 809, 1826].map(formatTimeLeft)).toEqual([
      '1 day',
      '45 days',
      '5 months',
      '1 year',
      '1 year 1 month',
      '1 year 8 months',
      '2 years',
      '2 years 3 months',
      '5 years',
    ]);
  });
});
