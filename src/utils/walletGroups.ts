import type { User, Wallet } from '../services/api';

export interface WalletGroup {
  name: string;
  total: number;
  wallets: Wallet[];
}

// The admin's wallets were grouped by name before groups could be chosen, so theirs keep that grouping
const getAdminDefault = ({ name, type }: Wallet): string => {
  const lower = name.toLowerCase();
  if (type === 'cash') return lower.includes('lẻ') || lower.includes('nhỏ') ? 'Tiền lẻ (Nhỏ)' : 'Tiền mặt lớn';
  if (type === 'e-wallet' || lower.includes('momo') || lower.includes('vnpay')) return 'Momo & VNPay';
  return ['TPBank', 'MBBank', 'Techcombank'].find(bank => lower.includes(bank.toLowerCase())) ?? '';
};

/** '' when the wallet is in no group */
export const getGroupName = (wallet: Wallet, role: User['role']): string =>
  wallet.group ?? (role === 'admin' ? getAdminDefault(wallet) : '');

export const groupWallets = (wallets: Wallet[], role: User['role']): WalletGroup[] => {
  const groups = new Map<string, WalletGroup>();
  wallets.forEach(wallet => {
    const name = getGroupName(wallet, role);
    if (!name) return;
    const group = groups.get(name) ?? { name, total: 0, wallets: [] };
    group.total += wallet.balance;
    group.wallets.push(wallet);
    groups.set(name, group);
  });
  return [...groups.values()];
};

export const getWalletIcon = (type: Wallet['type']): string => ({ bank: '🏦', 'e-wallet': '📱', cash: '💵' })[type];

export const getGroupIcon = ({ wallets }: WalletGroup): string =>
  wallets.every(w => w.type === wallets[0].type) ? getWalletIcon(wallets[0].type) : '📁';
