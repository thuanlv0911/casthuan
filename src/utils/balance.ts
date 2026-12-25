import type { Transaction, Wallet } from '../services/api';
import { formatCurrency } from './format';

export interface BalanceChange {
  walletId: string;
  delta: number;
}

// How a transaction moves money: negative delta = money leaves the wallet
export const getBalanceChanges = (tx: Omit<Transaction, 'id'>): BalanceChange[] => {
  if (tx.type === 'expense') return [{ walletId: tx.walletId, delta: -tx.amount }];
  if (tx.type === 'income') return [{ walletId: tx.walletId, delta: tx.amount }];
  if (!tx.destinationWalletId) return [];
  return [
    { walletId: tx.walletId, delta: -tx.amount },
    { walletId: tx.destinationWalletId, delta: tx.amount },
  ];
};

export const revertBalanceChanges = (changes: BalanceChange[]): BalanceChange[] =>
  changes.map(c => ({ ...c, delta: -c.delta }));

// Throws if the changes would take money from a wallet that cannot cover it.
// A wallet that is already negative can still receive money.
export const assertSufficientBalance = (wallets: Wallet[], changes: BalanceChange[]): void => {
  const totals = new Map<string, number>();
  changes.forEach(c => totals.set(c.walletId, (totals.get(c.walletId) ?? 0) + c.delta));

  totals.forEach((delta, walletId) => {
    const wallet = wallets.find(w => w.id === walletId);
    if (!wallet || delta >= 0 || wallet.balance + delta >= 0) return;
    throw new Error(
      `Số dư không đủ! Ví "${wallet.name}" đang có ${formatCurrency(wallet.balance)}, ` +
      `thao tác này trừ ${formatCurrency(-delta)} (thiếu ${formatCurrency(-(wallet.balance + delta))}).`
    );
  });
};
