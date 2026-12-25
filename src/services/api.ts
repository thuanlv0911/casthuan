export interface Wallet {
  id: string;
  name: string;
  type: 'cash' | 'bank' | 'e-wallet';
  balance: number;
  color: string;
  order?: number;
  group?: string; // '' = in no group; missing = never chosen
}

export interface Asset {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  valuePerUnit: number;
  purchasePricePerUnit: number;
  date: string;
  description: string;
  color: string;
}

export interface Saving {
  id: string;
  name: string;
  principal: number;
  annualRate: number; // percent
  termMonths: number; // 0 = no fixed term
  startDate: string;
  walletId: string; // 'none' = the deposit was made before using the app
  description?: string;
  status: 'active' | 'closed';
  closedDate?: string;
  closedWalletId?: string;
  receivedAmount?: number; // principal and interest paid out on closing
}

export interface Category {
  id: string;
  name: string;
  type: 'income' | 'expense';
  icon?: string;
}

export interface Transaction {
  id: string;
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  category: string;
  walletId: string;
  destinationWalletId?: string; // only for transfers
  date: string;
  description: string;
}

export interface RepaymentRecord {
  id: string;
  amount: number;
  date: string;
  walletId: string;
}

export interface Debt {
  id: string;
  borrower: string;
  groupName?: string; // set when merged with other people by hand
  amount: number;
  originalAmount?: number;
  walletId: string;
  date: string;
  description: string;
  status: 'pending' | 'paid';
  type: 'loan' | 'borrow';
  repayments?: RepaymentRecord[];
}

export interface User {
  id: string;
  username: string;
  displayName: string;
  role: 'admin' | 'user';
  status: 'pending' | 'active' | 'locked';
  createdAt: string;
  lastLoginAt?: string;
}

export interface ManagedUser extends User {
  stats: { wallets: number; balance: number; transactions: number; debts: number };
}

// Fired when the server no longer accepts the session, so the app can go back to the login screen
export const SESSION_EXPIRED_EVENT = 'casthuan:session-expired';

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Không kết nối được máy chủ. Vui lòng kiểm tra mạng rồi thử lại.');
  }
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    const data = await res.json().catch(() => null);
    throw new Error(data?.error || 'Có lỗi xảy ra, vui lòng thử lại.');
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const authApi = {
  // null when nobody is signed in; other failures (network, server) are thrown
  async me(): Promise<User | null> {
    // The page can load before the server is ready (`npm start` opens both), so keep trying for a while
    const giveUpAt = Date.now() + 10_000;
    for (;;) {
      const res = await fetch('/api/auth/me').catch(() => null);
      if (res?.status === 401) return null;
      if (res?.ok) return (await res.json()).user;
      if (Date.now() >= giveUpAt) throw new Error('Không kết nối được máy chủ. Vui lòng thử lại.');
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  },
  login: (username: string, password: string) =>
    request<{ user: User }>('POST', '/auth/login', { username, password }).then(r => r.user),
  register: (username: string, displayName: string, password: string) =>
    request<{ message: string }>('POST', '/auth/register', { username, displayName, password }).then(r => r.message),
  logout: () => request<void>('POST', '/auth/logout'),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>('POST', '/auth/password', { currentPassword, newPassword }),
};

export const adminApi = {
  getUsers: () => request<ManagedUser[]>('GET', '/admin/users'),
  setStatus: (id: string, status: 'active' | 'locked') => request<User>('PATCH', `/admin/users/${id}`, { status }),
  resetPassword: (id: string, password: string) => request<void>('POST', `/admin/users/${id}/password`, { password }),
  rejectUser: (id: string) => request<void>('DELETE', `/admin/users/${id}`),
};

// With viewUserId (admins only) every call targets that account, and the server refuses any change to it
export const createApi = (viewUserId?: string) => {
  const call = <T>(method: string, path: string, body?: unknown) =>
    request<T>(method, viewUserId ? `${path}?as=${encodeURIComponent(viewUserId)}` : path, body);

  return {
    // Wallets
    getWallets: () => call<Wallet[]>('GET', '/wallets'),
    createWallet: (data: Omit<Wallet, 'id'>) => call<Wallet>('POST', '/wallets', data),
    updateWallet: (id: string, data: Partial<Wallet>) => call<Wallet>('PATCH', `/wallets/${id}`, data),
    deleteWallet: (id: string) => call<void>('DELETE', `/wallets/${id}`),

    // Transactions, newest first
    getTransactions: async () => {
      const data = await call<Transaction[]>('GET', '/transactions');
      return data.sort((a, b) => {
        const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
        if (dateDiff !== 0) return dateDiff;
        return b.id.localeCompare(a.id);
      });
    },
    createTransaction: (data: Omit<Transaction, 'id'>) => call<Transaction>('POST', '/transactions', data),
    updateTransaction: (id: string, data: Omit<Transaction, 'id'>) => call<Transaction>('PUT', `/transactions/${id}`, data),
    deleteTransaction: (id: string) => call<void>('DELETE', `/transactions/${id}`),

    // Debts
    getDebts: () => call<Debt[]>('GET', '/debts'),
    createDebt: (data: Omit<Debt, 'id'>) => call<Debt>('POST', '/debts', data),
    updateDebt: (id: string, data: Partial<Debt>) => call<Debt>('PATCH', `/debts/${id}`, data),
    deleteDebt: (id: string) => call<void>('DELETE', `/debts/${id}`),

    // Assets
    getAssets: () => call<Asset[]>('GET', '/assets'),
    createAsset: (data: Omit<Asset, 'id'>) => call<Asset>('POST', '/assets', data),
    updateAsset: (id: string, data: Partial<Asset>) => call<Asset>('PATCH', `/assets/${id}`, data),
    deleteAsset: (id: string) => call<void>('DELETE', `/assets/${id}`),
    updateGoldPrices: () =>
      call<{ assets: Asset[]; updatedCount: number; details: string[]; skipped: string[] }>('POST', '/update-gold-prices'),

    // Savings
    getSavings: () => call<Saving[]>('GET', '/savings'),
    createSaving: (data: Omit<Saving, 'id'>) => call<Saving>('POST', '/savings', data),
    updateSaving: (id: string, data: Partial<Saving>) => call<Saving>('PATCH', `/savings/${id}`, data),
    deleteSaving: (id: string) => call<void>('DELETE', `/savings/${id}`),

    // Categories
    getCategories: () => call<Category[]>('GET', '/categories'),
    createCategory: (data: Omit<Category, 'id'>) => call<Category>('POST', '/categories', data),
    updateCategory: (id: string, data: Partial<Category>) => call<Category>('PATCH', `/categories/${id}`, data),
    deleteCategory: (id: string) => call<void>('DELETE', `/categories/${id}`),
  };
};
