export const periods = [7, 30, 90] as const;
export type Period = typeof periods[number];
export const historyDays = 90;

export type ReadingTotals = {
  views: number;
  started: number;
  finished: number;
  eligible: number;
  continued: number;
};

export function emptyTotals(): ReadingTotals {
  return { views: 0, started: 0, finished: 0, eligible: 0, continued: 0 };
}

export function addTotals(total: ReadingTotals, item: ReadingTotals) {
  total.views += item.views;
  total.started += item.started;
  total.finished += item.finished;
  total.eligible += item.eligible;
  total.continued += item.continued;
  return total;
}

export function byPeriod<T>(summarize: (period: Period) => T) {
  return { week: summarize(7), month: summarize(30), quarter: summarize(90) };
}

export function forPeriod<T>(values: { week: T; month: T; quarter: T }, days: Period) {
  return days === 7 ? values.week : days === 30 ? values.month : values.quarter;
}
