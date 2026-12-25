import type { Saving } from '../services/api';

const DAY_MS = 24 * 60 * 60 * 1000;
const parseDay = (day: string) => Date.parse(`${day}T00:00:00Z`);
const daysBetween = (from: string, to: string) => Math.max(0, Math.round((parseDay(to) - parseDay(from)) / DAY_MS));

/** Today as YYYY-MM-DD in the device's time zone */
export const getToday = (): string => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().split('T')[0];
};

/** null for savings without a term. 31/01 + 1 month is the last day of February. */
export const getMaturityDate = ({ startDate, termMonths }: Pick<Saving, 'startDate' | 'termMonths'>): string | null => {
  if (!termMonths) return null;
  const [year, month, day] = startDate.split('-').map(Number);
  const lastDayOfMonth = new Date(Date.UTC(year, month + termMonths, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + termMonths, Math.min(day, lastDayOfMonth))).toISOString().split('T')[0];
};

/** Simple interest over a 365-day year, as Vietnamese banks count it; stops at maturity */
export const getInterest = (saving: Pick<Saving, 'principal' | 'annualRate' | 'startDate' | 'termMonths'>, until: string): number => {
  const maturity = getMaturityDate(saving);
  const end = maturity && maturity < until ? maturity : until;
  return Math.round(saving.principal * (saving.annualRate / 100) * daysBetween(saving.startDate, end) / 365);
};

export const isMatured = (saving: Saving, today: string): boolean => {
  const maturity = getMaturityDate(saving);
  return maturity !== null && maturity <= today;
};

export const getDaysLeft = (saving: Saving, today: string): number | null => {
  const maturity = getMaturityDate(saving);
  return maturity === null ? null : daysBetween(today, maturity);
};

/** What the bank should pay on `date`. Leaving a term early usually loses the interest, so only the principal is assumed. */
export const getExpectedPayout = (saving: Saving, date: string): number => {
  const isEarly = saving.termMonths > 0 && !isMatured(saving, date);
  return saving.principal + (isEarly ? 0 : getInterest(saving, date));
};
