import type { Debt } from '../services/api';

export interface DebtGroup {
  key: string;
  name: string;
  debts: Debt[]; // oldest first
  total: number;
}

export interface RepaymentShare {
  debt: Debt;
  paid: number;
  remaining: number;
}

// "Anh  An" and "anh an" are the same person; accents still matter ("An" is not "Ân")
export const normalizeName = (name: string): string =>
  name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

// groupName is set when the user merges people by hand, otherwise debts group by borrower name
export const getDebtGroupName = (debt: Debt): string => (debt.groupName || debt.borrower).trim();

export const isManuallyGrouped = (debt: Debt): boolean =>
  !!debt.groupName && normalizeName(debt.groupName) !== normalizeName(debt.borrower);

export const sortOldestFirst = (debts: Debt[]): Debt[] =>
  [...debts].sort((a, b) => a.date.localeCompare(b.date));

export const groupDebts = (debts: Debt[]): DebtGroup[] => {
  const groups = new Map<string, DebtGroup>();
  // Oldest first inside each group, while groups keep the order of the list
  debts.forEach(d => {
    const name = getDebtGroupName(d);
    const key = normalizeName(name);
    const group = groups.get(key) ?? { key, name, debts: [], total: 0 };
    group.debts.push(d);
    group.total += d.amount;
    groups.set(key, group);
  });
  return [...groups.values()].map(g => {
    const sorted = sortOldestFirst(g.debts);
    return { ...g, name: getDebtGroupName(sorted[0]), debts: sorted };
  });
};

// Spreads one payment over several debts, oldest first. Debts the money does not reach are left out.
export const allocateRepayment = (debts: Debt[], amount: number): RepaymentShare[] => {
  let left = amount;
  const shares: RepaymentShare[] = [];
  for (const debt of sortOldestFirst(debts)) {
    const paid = Math.min(left, debt.amount);
    if (paid <= 0) continue;
    shares.push({ debt, paid, remaining: debt.amount - paid });
    left -= paid;
  }
  return shares;
};
