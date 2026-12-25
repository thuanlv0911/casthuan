import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import { createApi } from '../services/api';
import type { Wallet, Transaction, Debt, Asset, Saving, Category, User } from '../services/api';
import { assertSufficientBalance, getBalanceChanges, revertBalanceChanges } from '../utils/balance';
import { SAVING_CATEGORIES } from '../utils/categories';
import { allocateRepayment, getDebtGroupName, normalizeName, sortOldestFirst } from '../utils/debts';
import { formatCurrency } from '../utils/format';

export interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface AppContextType {
  owner: User; // whose data is on screen
  isReadOnly: boolean; // true while an admin looks at someone else's data
  wallets: Wallet[];
  transactions: Transaction[];
  debts: Debt[];
  assets: Asset[];
  savings: Saving[];
  categories: Category[];
  isLoading: boolean;
  error: string | null;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  refreshData: () => Promise<void>;
  addTransaction: (tx: Omit<Transaction, 'id'>) => Promise<void>;
  updateTransaction: (id: string, tx: Omit<Transaction, 'id'>) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  addWallet: (wallet: Omit<Wallet, 'id'>) => Promise<void>;
  updateWallet: (id: string, wallet: Partial<Wallet>) => Promise<void>;
  setWalletGroups: (changes: { id: string; group: string }[]) => Promise<void>;
  deleteWallet: (id: string) => Promise<void>;
  addDebt: (debt: Omit<Debt, 'id'>) => Promise<void>;
  repayDebts: (ids: string[], amount: number, walletId: string) => Promise<void>;
  setDebtGroup: (ids: string[], groupName: string) => Promise<void>;
  deleteDebt: (id: string) => Promise<void>;
  addAsset: (asset: Omit<Asset, 'id'>) => Promise<void>;
  updateAsset: (id: string, asset: Partial<Asset>) => Promise<void>;
  deleteAsset: (id: string) => Promise<void>;
  updateGoldPrices: () => Promise<{ updatedCount: number; details: string[]; skipped: string[] }>;
  addSaving: (saving: Omit<Saving, 'id' | 'status'>) => Promise<void>;
  updateSaving: (id: string, saving: Partial<Saving>) => Promise<void>;
  closeSaving: (id: string, receivedAmount: number, walletId: string, date: string) => Promise<void>;
  deleteSaving: (id: string) => Promise<void>;
  addCategory: (category: Omit<Category, 'id'>) => Promise<void>;
  updateCategory: (id: string, category: Partial<Category>) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  toasts: Toast[];
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const WALLET_ORDER_MAP: { [key: string]: number } = {
  'tiền lẻ (nhỏ)': 1,
  'tpbank': 2,
  'tpbankuni': 3,
  'mbbanksdt': 4,
  'mbbank36': 5,
  'tiền mặt (lớn)': 6,
  'vnpay': 7,
  'momo': 8,
  'techcombank': 9
};

const getWalletSortOrder = (name: string): number => {
  const normalized = name.toLowerCase().trim();
  for (const [key, value] of Object.entries(WALLET_ORDER_MAP)) {
    if (normalized.includes(key)) {
      return value;
    }
  }
  return 999;
};

const AppContext = createContext<AppContextType | undefined>(undefined);

interface AppProviderProps {
  owner: User;
  isReadOnly: boolean;
  children: ReactNode;
}

// Mount with key={owner.id} so nothing from one account stays on screen after switching to another
export const AppProvider: React.FC<AppProviderProps> = ({ owner, isReadOnly, children }) => {
  const api = useMemo(() => createApi(isReadOnly ? owner.id : undefined), [isReadOnly, owner.id]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [savings, setSavings] = useState<Saving[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  };

  const refreshData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [wData, tData, dData, aData, sData, cData] = await Promise.all([
        api.getWallets(),
        api.getTransactions(),
        api.getDebts(),
        api.getAssets(),
        api.getSavings(),
        api.getCategories()
      ]);
      const sortedWallets = wData.sort((a, b) => getWalletSortOrder(a.name) - getWalletSortOrder(b.name));
      setWallets(sortedWallets);
      setTransactions(tData);
      setDebts(dData);
      setAssets(aData);
      setSavings(sData);
      setCategories(cData);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Có lỗi xảy ra khi đồng bộ dữ liệu.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshData();
    // Runs once per account: the provider is remounted when the owner changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addTransaction = async (txData: Omit<Transaction, 'id'>) => {
    setIsLoading(true);
    try {
      assertSufficientBalance(wallets, getBalanceChanges(txData));

      // 1. Create transaction on server
      const newTx = await api.createTransaction(txData);
      // Add delay for json-server file system write
      await new Promise(resolve => setTimeout(resolve, 100));

      // 2. Calculate updated wallet balances
      const updatedWallets = [...wallets];

      if (txData.type === 'expense') {
        const walletIndex = updatedWallets.findIndex(w => w.id === txData.walletId);
        if (walletIndex !== -1) {
          const w = updatedWallets[walletIndex];
          const newBalance = w.balance - txData.amount;
          await api.updateWallet(w.id, { balance: newBalance });
          updatedWallets[walletIndex] = { ...w, balance: newBalance };
        }
      } else if (txData.type === 'income') {
        const walletIndex = updatedWallets.findIndex(w => w.id === txData.walletId);
        if (walletIndex !== -1) {
          const w = updatedWallets[walletIndex];
          const newBalance = w.balance + txData.amount;
          await api.updateWallet(w.id, { balance: newBalance });
          updatedWallets[walletIndex] = { ...w, balance: newBalance };
        }
      } else if (txData.type === 'transfer' && txData.destinationWalletId) {
        // Source wallet (From)
        const srcIndex = updatedWallets.findIndex(w => w.id === txData.walletId);
        if (srcIndex !== -1) {
          const srcW = updatedWallets[srcIndex];
          const newSrcBalance = srcW.balance - txData.amount;
          await api.updateWallet(srcW.id, { balance: newSrcBalance });
          updatedWallets[srcIndex] = { ...srcW, balance: newSrcBalance };
        }
        // Add delay for json-server file system write
        await new Promise(resolve => setTimeout(resolve, 100));
        // Destination wallet (To)
        const destIndex = updatedWallets.findIndex(w => w.id === txData.destinationWalletId);
        if (destIndex !== -1) {
          const destW = updatedWallets[destIndex];
          const newDestBalance = destW.balance + txData.amount;
          await api.updateWallet(destW.id, { balance: newDestBalance });
          updatedWallets[destIndex] = { ...destW, balance: newDestBalance };
        }
      }

      setWallets(updatedWallets);
      setTransactions(prev => [newTx, ...prev].sort((a, b) => {
        const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
        if (dateDiff !== 0) return dateDiff;
        return b.id.localeCompare(a.id);
      }));

      if (txData.type === 'expense') {
        showToast('Đã ghi nhận khoản chi tiêu!', 'success');
      } else if (txData.type === 'income') {
        showToast('Đã ghi nhận khoản thu nhập!', 'success');
      } else if (txData.type === 'transfer') {
        showToast('Chuyển khoản thành công!', 'success');
      }
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể thêm giao dịch.');
    } finally {
      setIsLoading(false);
    }
  };

  const deleteTransaction = async (id: string) => {
    setIsLoading(true);
    try {
      const txToDelete = transactions.find(t => t.id === id);
      if (!txToDelete) return;

      assertSufficientBalance(wallets, revertBalanceChanges(getBalanceChanges(txToDelete)));

      // 1. Delete on server
      await api.deleteTransaction(id);
      // Add delay for json-server file system write
      await new Promise(resolve => setTimeout(resolve, 100));

      // 2. Revert the wallet balance
      const updatedWallets = [...wallets];

      if (txToDelete.type === 'expense') {
        const walletIndex = updatedWallets.findIndex(w => w.id === txToDelete.walletId);
        if (walletIndex !== -1) {
          const w = updatedWallets[walletIndex];
          const revertedBalance = w.balance + txToDelete.amount;
          await api.updateWallet(w.id, { balance: revertedBalance });
          updatedWallets[walletIndex] = { ...w, balance: revertedBalance };
        }
      } else if (txToDelete.type === 'income') {
        const walletIndex = updatedWallets.findIndex(w => w.id === txToDelete.walletId);
        if (walletIndex !== -1) {
          const w = updatedWallets[walletIndex];
          const revertedBalance = w.balance - txToDelete.amount;
          await api.updateWallet(w.id, { balance: revertedBalance });
          updatedWallets[walletIndex] = { ...w, balance: revertedBalance };
        }
      } else if (txToDelete.type === 'transfer' && txToDelete.destinationWalletId) {
        // Source wallet (Add back the transferred amount)
        const srcIndex = updatedWallets.findIndex(w => w.id === txToDelete.walletId);
        if (srcIndex !== -1) {
          const srcW = updatedWallets[srcIndex];
          const revertedSrcBalance = srcW.balance + txToDelete.amount;
          await api.updateWallet(srcW.id, { balance: revertedSrcBalance });
          updatedWallets[srcIndex] = { ...srcW, balance: revertedSrcBalance };
        }
        // Add delay for json-server file system write
        await new Promise(resolve => setTimeout(resolve, 100));
        // Destination wallet (Subtract the transferred amount)
        const destIndex = updatedWallets.findIndex(w => w.id === txToDelete.destinationWalletId);
        if (destIndex !== -1) {
          const destW = updatedWallets[destIndex];
          const revertedDestBalance = destW.balance - txToDelete.amount;
          await api.updateWallet(destW.id, { balance: revertedDestBalance });
          updatedWallets[destIndex] = { ...destW, balance: revertedDestBalance };
        }
      }

      setWallets(updatedWallets);
      setTransactions(prev => prev.filter(t => t.id !== id));
      showToast('Đã xóa giao dịch!', 'info');
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể xóa giao dịch.');
    } finally {
      setIsLoading(false);
    }
  };

  const updateTransaction = async (id: string, txData: Omit<Transaction, 'id'>) => {
    setIsLoading(true);
    try {
      const oldTx = transactions.find(t => t.id === id);
      if (!oldTx) return;

      assertSufficientBalance(wallets, [
        ...revertBalanceChanges(getBalanceChanges(oldTx)),
        ...getBalanceChanges(txData),
      ]);

      // 1. Revert old transaction balances
      const tempWallets = wallets.map(w => ({ ...w }));
      
      const revertBalance = (tx: Transaction) => {
        if (tx.type === 'expense') {
          const idx = tempWallets.findIndex(w => w.id === tx.walletId);
          if (idx !== -1) tempWallets[idx].balance += tx.amount;
        } else if (tx.type === 'income') {
          const idx = tempWallets.findIndex(w => w.id === tx.walletId);
          if (idx !== -1) tempWallets[idx].balance -= tx.amount;
        } else if (tx.type === 'transfer' && tx.destinationWalletId) {
          const srcIdx = tempWallets.findIndex(w => w.id === tx.walletId);
          if (srcIdx !== -1) tempWallets[srcIdx].balance += tx.amount;
          const destIdx = tempWallets.findIndex(w => w.id === tx.destinationWalletId);
          if (destIdx !== -1) tempWallets[destIdx].balance -= tx.amount;
        }
      };

      const applyBalance = (tx: Omit<Transaction, 'id'>) => {
        if (tx.type === 'expense') {
          const idx = tempWallets.findIndex(w => w.id === tx.walletId);
          if (idx !== -1) tempWallets[idx].balance -= tx.amount;
        } else if (tx.type === 'income') {
          const idx = tempWallets.findIndex(w => w.id === tx.walletId);
          if (idx !== -1) tempWallets[idx].balance += tx.amount;
        } else if (tx.type === 'transfer' && tx.destinationWalletId) {
          const srcIdx = tempWallets.findIndex(w => w.id === tx.walletId);
          if (srcIdx !== -1) tempWallets[srcIdx].balance -= tx.amount;
          const destIdx = tempWallets.findIndex(w => w.id === tx.destinationWalletId);
          if (destIdx !== -1) tempWallets[destIdx].balance += tx.amount;
        }
      };

      revertBalance(oldTx);

      // 2. Apply new transaction balances
      applyBalance(txData);

      // 3. Save updates to server
      const newTx = await api.updateTransaction(id, txData);

      const affectedWalletIds = new Set<string>();
      affectedWalletIds.add(oldTx.walletId);
      affectedWalletIds.add(txData.walletId);
      if (oldTx.destinationWalletId) affectedWalletIds.add(oldTx.destinationWalletId);
      if (txData.destinationWalletId) affectedWalletIds.add(txData.destinationWalletId);

      for (const wId of affectedWalletIds) {
        const w = tempWallets.find(wallet => wallet.id === wId);
        if (w) {
          // Add delay to prevent concurrent writes to file-based db.json
          await new Promise(resolve => setTimeout(resolve, 100));
          await api.updateWallet(w.id, { balance: w.balance });
        }
      }

      // 4. Update React states
      setWallets(tempWallets);
      setTransactions(prev => prev.map(t => t.id === id ? newTx : t).sort((a, b) => {
        const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
        if (dateDiff !== 0) return dateDiff;
        return b.id.localeCompare(a.id);
      }));
      showToast('Đã cập nhật giao dịch thành công!', 'success');
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể cập nhật giao dịch.');
    } finally {
      setIsLoading(false);
    }
  };

  const addWallet = async (walletData: Omit<Wallet, 'id'>) => {
    setIsLoading(true);
    try {
      const newWallet = await api.createWallet(walletData);
      setWallets(prev => [...prev, newWallet].sort((a, b) => getWalletSortOrder(a.name) - getWalletSortOrder(b.name)));
      showToast(`Đã thêm ví "${walletData.name}" thành công!`, 'success');
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể thêm ví.');
    } finally {
      setIsLoading(false);
    }
  };

  const updateWallet = async (id: string, walletData: Partial<Wallet>) => {
    setIsLoading(true);
    try {
      const updatedWallet = await api.updateWallet(id, walletData);
      setWallets(prev =>
        prev.map(w => w.id === id ? { ...w, ...updatedWallet } : w)
            .sort((a, b) => getWalletSortOrder(a.name) - getWalletSortOrder(b.name))
      );
      showToast('Đã cập nhật thông tin ví!', 'success');
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể cập nhật ví.');
    } finally {
      setIsLoading(false);
    }
  };

  const setWalletGroups = async (changes: { id: string; group: string }[]) => {
    setIsLoading(true);
    try {
      const results = await Promise.allSettled(changes.map(({ id, group }) => api.updateWallet(id, { group })));
      const saved = new Map(results.flatMap(r => r.status === 'fulfilled' ? [[r.value.id, r.value] as const] : []));
      setWallets(prev => prev.map(w => saved.get(w.id) ?? w));
      if (saved.size < changes.length) throw new Error('Chưa lưu được hết các ví trong nhóm. Vui lòng thử lại.');
      showToast('Đã cập nhật nhóm ví!', 'success');
    } finally {
      setIsLoading(false);
    }
  };

  const deleteWallet = async (id: string) => {
    setIsLoading(true);
    try {
      await api.deleteWallet(id);
      setWallets(prev => prev.filter(w => w.id !== id));
      showToast('Đã xóa ví!', 'info');
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể xóa ví.');
    } finally {
      setIsLoading(false);
    }
  };

  const addDebt = async (debtData: Omit<Debt, 'id'>) => {
    setIsLoading(true);
    try {
      // Lending takes money out of the wallet ('none' matches no wallet, so it is skipped)
      if (debtData.type === 'loan') {
        assertSufficientBalance(wallets, [{ walletId: debtData.walletId, delta: -debtData.amount }]);
      }

      // A name the user already merged into someone else keeps going to that person
      const mergedDebt = debts.find(d =>
        d.groupName && d.status !== 'paid' && d.type === debtData.type &&
        normalizeName(d.borrower) === normalizeName(debtData.borrower)
      );

      const dataToSave = {
        ...debtData,
        groupName: mergedDebt?.groupName,
        originalAmount: debtData.originalAmount ?? debtData.amount,
        repayments: debtData.repayments ?? []
      };
      // 1. Create debt on server
      const newDebt = await api.createDebt(dataToSave as any);
      // Add delay for json-server file system write
      await new Promise(resolve => setTimeout(resolve, 100));

      if (debtData.walletId && debtData.walletId !== 'none' && debtData.walletId !== '') {
        const isBorrow = debtData.type === 'borrow';
        const txType = isBorrow ? 'income' : 'expense';
        const categoryName = isBorrow ? 'Đi vay' : 'Nợ';
        const txDescription = isBorrow
          ? `Vay từ ${debtData.borrower}: ${debtData.description || 'Vay nợ'}`
          : `Cho ${debtData.borrower} vay: ${debtData.description || 'Cho vay'}`;

        // 2. Create the associated transaction
        const newTx = await api.createTransaction({
          type: txType,
          amount: debtData.amount,
          category: categoryName,
          walletId: debtData.walletId,
          date: debtData.date,
          description: txDescription,
        });
        // Add delay for json-server file system write
        await new Promise(resolve => setTimeout(resolve, 100));

        // 3. Update wallet balance
        const updatedWallets = [...wallets];
        const walletIndex = updatedWallets.findIndex(w => w.id === debtData.walletId);
        if (walletIndex !== -1) {
          const w = updatedWallets[walletIndex];
          const newBalance = isBorrow ? w.balance + debtData.amount : w.balance - debtData.amount;
          await api.updateWallet(w.id, { balance: newBalance });
          updatedWallets[walletIndex] = { ...w, balance: newBalance };
        }

        setWallets(updatedWallets);
        setTransactions(prev => [newTx, ...prev].sort((a, b) => {
          const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
          if (dateDiff !== 0) return dateDiff;
          return b.id.localeCompare(a.id);
        }));
      }

      setDebts(prev => [newDebt, ...prev]);
      showToast(`Đã ghi nhận nợ mới từ ${debtData.borrower}!`, 'success');
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể ghi nợ mới.');
    } finally {
      setIsLoading(false);
    }
  };

  // Records one payment against one or more debts of the same person, oldest debt first
  const repayDebts = async (ids: string[], amountToRepay: number, destWalletId: string) => {
    setIsLoading(true);
    try {
      const targets = sortOldestFirst(debts.filter(d => ids.includes(d.id)));
      if (targets.length === 0) throw new Error('Không tìm thấy khoản nợ.');

      const isBorrow = targets[0].type === 'borrow';
      const personName = targets.length === 1 ? targets[0].borrower : getDebtGroupName(targets[0]);
      const totalRemaining = targets.reduce((sum, d) => sum + d.amount, 0);

      if (amountToRepay > totalRemaining) {
        const remaining = formatCurrency(totalRemaining);
        throw new Error(
          (isBorrow ? `Bạn chỉ còn nợ ${personName} ${remaining}` : `${personName} chỉ còn nợ ${remaining}`) +
          `, không thể ghi ${formatCurrency(amountToRepay)}.`
        );
      }

      // Paying back what I borrowed takes money out of the wallet
      if (isBorrow) {
        assertSufficientBalance(wallets, [{ walletId: destWalletId, delta: -amountToRepay }]);
      }

      const shares = allocateRepayment(targets, amountToRepay);
      const isPaidOff = amountToRepay === totalRemaining;
      const todayStr = new Date().toISOString().split('T')[0];

      const defaultNote = 'Trả nợ';
      const note = shares.length > 1 ? `Gộp ${shares.length} khoản` : shares[0].debt.description || defaultNote;
      const txDescription = isBorrow
        ? `Trả nợ cho ${personName}: ${note}`
        : `${personName} trả nợ: ${note}`;

      // 1. Update the debts, then create a single transaction for the whole payment
      const updatedDebts: Debt[] = [];
      let newTx: Transaction;
      try {
        for (const { debt, paid, remaining } of shares) {
          const previousRepayments = debt.repayments || [];
          // A paid-off debt is kept so its history stays readable
          updatedDebts.push(await api.updateDebt(debt.id, {
            amount: remaining,
            // Older debts may not have originalAmount, rebuild it before the remaining amount reaches 0
            originalAmount: debt.originalAmount ?? debt.amount + previousRepayments.reduce((sum, r) => sum + r.amount, 0),
            status: remaining === 0 ? 'paid' : 'pending',
            repayments: [...previousRepayments, {
              id: Math.random().toString(36).substring(2, 9),
              amount: paid,
              date: todayStr,
              walletId: destWalletId
            }]
          }));
        }

        newTx = await api.createTransaction({
          type: isBorrow ? 'expense' : 'income',
          amount: amountToRepay,
          category: isBorrow ? 'Trả nợ' : 'Nợ',
          walletId: destWalletId,
          date: todayStr,
          description: txDescription,
        });
      } catch (err) {
        // Put back the debts already updated, so a failed payment does not count for some of them
        await Promise.allSettled(shares.slice(0, updatedDebts.length).map(({ debt }) =>
          api.updateDebt(debt.id, { amount: debt.amount, status: 'pending', repayments: debt.repayments || [] })
        ));
        throw err;
      }

      // 2. Update wallet balance
      const updatedWallets = [...wallets];
      const walletIndex = updatedWallets.findIndex(w => w.id === destWalletId);
      if (walletIndex !== -1) {
        const w = updatedWallets[walletIndex];
        const newBalance = isBorrow ? w.balance - amountToRepay : w.balance + amountToRepay;
        await api.updateWallet(w.id, { balance: newBalance });
        updatedWallets[walletIndex] = { ...w, balance: newBalance };
      }

      setWallets(updatedWallets);
      setDebts(prev => prev.map(d => updatedDebts.find(u => u.id === d.id) ?? d));

      setTransactions(prev => [newTx, ...prev].sort((a, b) => {
        const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
        if (dateDiff !== 0) return dateDiff;
        return b.id.localeCompare(a.id);
      }));

      if (isPaidOff) {
        showToast(targets.length > 1
          ? `Đã tất toán ${targets.length} khoản nợ với ${personName}!`
          : `Đã tất toán khoản nợ với ${personName}!`, 'success');
      } else if (isBorrow) {
        showToast(`Đã trả nợ cho ${personName} thành công!`, 'success');
      } else {
        showToast(`Đã thu hồi nợ từ ${personName} thành công!`, 'success');
      }
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể thu hồi nợ.');
    } finally {
      setIsLoading(false);
    }
  };

  // An empty groupName puts the debts back under their own borrower name
  const setDebtGroup = async (ids: string[], groupName: string) => {
    setIsLoading(true);
    try {
      for (const id of ids) {
        const updated = await api.updateDebt(id, { groupName });
        setDebts(prev => prev.map(d => d.id === id ? updated : d));
      }
      showToast(groupName ? `Đã gộp vào "${groupName}"!` : 'Đã tách khoản nợ ra riêng!', 'success');
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể cập nhật nhóm nợ.');
    } finally {
      setIsLoading(false);
    }
  };

  const deleteDebt = async (id: string) => {
    setIsLoading(true);
    try {
      await api.deleteDebt(id);
      setDebts(prev => prev.filter(d => d.id !== id));
      showToast('Đã xóa khoản nợ khỏi sổ!', 'info');
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể xóa khoản nợ.');
    } finally {
      setIsLoading(false);
    }
  };

  const addAsset = async (assetData: Omit<Asset, 'id'>) => {
    setIsLoading(true);
    try {
      const newAsset = await api.createAsset(assetData);
      setAssets(prev => [newAsset, ...prev]);
      showToast('Đã thêm tài sản mới!', 'success');
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể thêm tài sản mới.');
    } finally {
      setIsLoading(false);
    }
  };

  const updateAsset = async (id: string, assetData: Partial<Asset>) => {
    setIsLoading(true);
    try {
      const updatedAsset = await api.updateAsset(id, assetData);
      setAssets(prev => prev.map(a => a.id === id ? updatedAsset : a));
      showToast('Đã cập nhật thông tin tài sản!', 'success');
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể cập nhật tài sản.');
    } finally {
      setIsLoading(false);
    }
  };

  const deleteAsset = async (id: string) => {
    setIsLoading(true);
    try {
      await api.deleteAsset(id);
      setAssets(prev => prev.filter(a => a.id !== id));
      showToast('Đã xóa tài sản!', 'info');
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể xóa tài sản.');
    } finally {
      setIsLoading(false);
    }
  };

  const updateGoldPrices = async () => {
    setIsLoading(true);
    try {
      const result = await api.updateGoldPrices();
      setAssets(result.assets);
      return result;
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể cập nhật giá vàng từ website.');
    } finally {
      setIsLoading(false);
    }
  };

  // Saves transactions that all belong to one wallet and moves its balance to match
  const recordOnWallet = async (walletId: string, items: Pick<Transaction, 'type' | 'amount' | 'category' | 'date' | 'description'>[]) => {
    const wallet = wallets.find(w => w.id === walletId);
    if (!wallet) throw new Error('Không tìm thấy ví.');
    const txs = items.map(item => ({ ...item, walletId }));
    const changes = txs.flatMap(getBalanceChanges);
    assertSufficientBalance(wallets, changes);

    const created: Transaction[] = [];
    let updatedWallet: Wallet;
    try {
      for (const tx of txs) created.push(await api.createTransaction(tx));
      updatedWallet = await api.updateWallet(walletId, { balance: changes.reduce((sum, c) => sum + c.delta, wallet.balance) });
    } catch (err) {
      await Promise.allSettled(created.map(tx => api.deleteTransaction(tx.id)));
      throw err;
    }

    setWallets(prev => prev.map(w => w.id === walletId ? updatedWallet : w));
    setTransactions(prev => [...created, ...prev].sort((a, b) => {
      const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
      if (dateDiff !== 0) return dateDiff;
      return b.id.localeCompare(a.id);
    }));
  };

  const takeSavingFromWallet = ({ walletId, principal, name, startDate }: Omit<Saving, 'id' | 'status'>) =>
    recordOnWallet(walletId, [{
      type: 'expense', amount: principal, category: SAVING_CATEGORIES.deposit, date: startDate, description: `Gửi tiết kiệm ${name}`
    }]);

  const addSaving = async (savingData: Omit<Saving, 'id' | 'status'>) => {
    setIsLoading(true);
    try {
      const { walletId, principal } = savingData;
      // 'none' matches no wallet, so it is skipped
      assertSufficientBalance(wallets, [{ walletId, delta: -principal }]);

      const newSaving = await api.createSaving({ ...savingData, status: 'active' });
      if (walletId !== 'none') {
        try {
          await takeSavingFromWallet(savingData);
        } catch (err) {
          await api.deleteSaving(newSaving.id).catch(console.error);
          throw err;
        }
      }
      setSavings(prev => [newSaving, ...prev]);
      showToast('Đã thêm khoản tiết kiệm!', 'success');
    } catch (err) {
      console.error(err);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const updateSaving = async (id: string, savingData: Partial<Saving>) => {
    setIsLoading(true);
    try {
      const current = savings.find(s => s.id === id);
      if (!current) throw new Error('Không tìm thấy khoản tiết kiệm.');
      // A saving added without a wallet can still be taken out of one later
      const next = { ...current, ...savingData };
      const isNewlyCharged = current.walletId === 'none' && next.walletId !== 'none';
      if (isNewlyCharged) assertSufficientBalance(wallets, [{ walletId: next.walletId, delta: -next.principal }]);

      const updated = await api.updateSaving(id, savingData);
      if (isNewlyCharged) {
        try {
          await takeSavingFromWallet(next);
        } catch (err) {
          await api.updateSaving(id, current).catch(console.error);
          throw err;
        }
      }
      setSavings(prev => prev.map(s => s.id === id ? updated : s));
      showToast('Đã cập nhật khoản tiết kiệm!', 'success');
    } catch (err) {
      console.error(err);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  // Pays principal and interest into a wallet. The saving is kept so its history stays readable.
  const closeSaving = async (id: string, receivedAmount: number, walletId: string, date: string) => {
    setIsLoading(true);
    try {
      const saving = savings.find(s => s.id === id && s.status === 'active');
      if (!saving) throw new Error('Không tìm thấy khoản tiết kiệm đang gửi.');

      const closed = await api.updateSaving(id, { status: 'closed', closedDate: date, closedWalletId: walletId, receivedAmount });
      try {
        const interest = receivedAmount - saving.principal;
        await recordOnWallet(walletId, [
          {
            type: 'income', amount: Math.min(receivedAmount, saving.principal), category: SAVING_CATEGORIES.withdraw, date,
            description: `Tất toán tiết kiệm ${saving.name}`
          },
          ...(interest > 0 ? [{
            type: 'income' as const, amount: interest, category: SAVING_CATEGORIES.interest, date, description: `Lãi tiết kiệm ${saving.name}`
          }] : [])
        ]);
      } catch (err) {
        await api.updateSaving(id, { status: 'active' }).catch(console.error);
        throw err;
      }
      setSavings(prev => prev.map(s => s.id === id ? closed : s));
      showToast(`Đã tất toán khoản tiết kiệm ${saving.name}!`, 'success');
    } catch (err) {
      console.error(err);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const deleteSaving = async (id: string) => {
    setIsLoading(true);
    try {
      await api.deleteSaving(id);
      setSavings(prev => prev.filter(s => s.id !== id));
      showToast('Đã xóa khoản tiết kiệm!', 'info');
    } catch (err) {
      console.error(err);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const addCategory = async (catData: Omit<Category, 'id'>) => {
    setIsLoading(true);
    try {
      const newCat = await api.createCategory(catData);
      setCategories(prev => [...prev, newCat]);
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể thêm hạng mục mới.');
    } finally {
      setIsLoading(false);
    }
  };

  const updateCategory = async (id: string, catData: Partial<Category>) => {
    setIsLoading(true);
    try {
      const updatedCat = await api.updateCategory(id, catData);
      setCategories(prev => prev.map(c => c.id === id ? updatedCat : c));
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể cập nhật hạng mục.');
    } finally {
      setIsLoading(false);
    }
  };

  const deleteCategory = async (id: string) => {
    setIsLoading(true);
    try {
      await api.deleteCategory(id);
      setCategories(prev => prev.filter(c => c.id !== id));
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Không thể xóa hạng mục.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AppContext.Provider
      value={{
        owner,
        isReadOnly,
        wallets,
        transactions,
        debts,
        assets,
        categories,
        isLoading,
        error,
        activeTab,
        setActiveTab,
        refreshData,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        addWallet,
        updateWallet,
        setWalletGroups,
        deleteWallet,
        addDebt,
        repayDebts,
        setDebtGroup,
        deleteDebt,
        addAsset,
        updateAsset,
        deleteAsset,
        updateGoldPrices,
        savings,
        addSaving,
        updateSaving,
        closeSaving,
        deleteSaving,
        addCategory,
        updateCategory,
        deleteCategory,
        toasts,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
