import React, { useMemo, useState } from 'react';
import { ChevronRight, TrendingUp, TrendingDown, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCurrency, formatDate } from '../utils/format';
import { countsInStats } from '../utils/categories';
import type { Transaction } from '../services/api';

type Kind = 'income' | 'expense';

interface CategoryTotal {
  name: string;
  value: number;
  transactions: Transaction[]; // newest first
}

// Transfers only count when looking at a single wallet: there they are money coming in or going out
const classify = (t: Transaction, walletId: string): { kind: Kind; name: string } | null => {
  if (t.type !== 'transfer') return walletId === 'All' || t.walletId === walletId ? { kind: t.type, name: t.category } : null;
  if (walletId === 'All') return null;
  if (t.walletId === walletId) return { kind: 'expense', name: 'Chuyển khoản đi' };
  return t.destinationWalletId === walletId ? { kind: 'income', name: 'Chuyển khoản đến' } : null;
};

const groupByCategory = (transactions: Transaction[], walletId: string, kind: Kind): CategoryTotal[] => {
  const totals = new Map<string, CategoryTotal>();
  transactions.forEach(t => {
    const entry = classify(t, walletId);
    if (entry?.kind !== kind) return;
    const total = totals.get(entry.name) ?? { name: entry.name, value: 0, transactions: [] };
    total.value += t.amount;
    total.transactions.push(t);
    totals.set(entry.name, total);
  });
  totals.forEach(total => total.transactions.sort((a, b) => b.date.localeCompare(a.date)));
  return [...totals.values()].sort((a, b) => b.value - a.value);
};

const sumOf = (totals: CategoryTotal[]) => totals.reduce((sum, item) => sum + item.value, 0);

interface CategoryListProps {
  items: CategoryTotal[];
  kind: Kind;
  onSelect: (name: string) => void;
}

const CategoryList: React.FC<CategoryListProps> = ({ items, kind, onSelect }) => {
  const sum = sumOf(items);
  return (
    <div style={{ background: 'var(--card-bg)', borderRadius: '20px', padding: '8px', border: '1px solid var(--card-border)' }}>
      {items.map(item => {
        const ratio = sum > 0 ? (item.value / sum) * 100 : 0;
        return (
          <button
            key={item.name}
            type="button"
            onClick={() => onSelect(item.name)}
            style={{
              width: '100%',
              background: 'none',
              border: 'none',
              padding: '10px 8px',
              color: 'var(--text-primary)',
              fontFamily: 'var(--font-sans)',
              fontSize: '13px',
              fontWeight: 600,
              textAlign: 'left',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                <span style={{ minWidth: 0, wordBreak: 'break-word' }}>{item.name}</span>
                <span style={{ color: 'var(--text-secondary)', flexShrink: 0 }}>
                  {formatCurrency(item.value)}{' '}
                  <strong style={{ color: kind === 'income' ? 'var(--income-color)' : 'var(--primary)', marginLeft: '6px' }}>{ratio.toFixed(0)}%</strong>
                </span>
              </span>
              <span style={{ height: '6px', background: 'rgb(var(--overlay) / 0.05)', borderRadius: '3px', overflow: 'hidden' }}>
                <span style={{ display: 'block', width: `${ratio}%`, height: '100%', background: `var(--${kind}-color)`, borderRadius: '3px' }} />
              </span>
            </span>
            <ChevronRight size={16} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
          </button>
        );
      })}
    </div>
  );
};

export const Analytics: React.FC = () => {
  const { transactions, wallets } = useApp();

  const now = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1); // 0 = the whole year
  const [selectedWalletId, setSelectedWalletId] = useState<string>('All');
  const [openCategory, setOpenCategory] = useState<{ kind: Kind; name: string } | null>(null);

  // The current month is always offered, even before it has any transaction
  const availableMonths = [...new Set([
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
    ...transactions.map(t => t.date.slice(0, 7))
  ])].sort().reverse();
  const years = [...new Set(availableMonths.map(m => Number(m.slice(0, 4))))];
  const getMonths = (year: number) => availableMonths.filter(m => m.startsWith(`${year}-`)).map(m => Number(m.slice(5)));

  const handleYearChange = (year: number) => {
    setSelectedYear(year);
    if (!getMonths(year).includes(selectedMonth)) setSelectedMonth(0);
  };

  const periodName = selectedMonth ? `tháng ${selectedMonth}/${selectedYear}` : `năm ${selectedYear}`;
  const datePrefix = selectedMonth ? `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-` : `${selectedYear}-`;

  const breakdown = useMemo(() => {
    const inPeriod = transactions.filter(t => t.date.startsWith(datePrefix) && countsInStats(t.category));
    return {
      income: groupByCategory(inPeriod, selectedWalletId, 'income'),
      expense: groupByCategory(inPeriod, selectedWalletId, 'expense')
    };
  }, [transactions, datePrefix, selectedWalletId]);

  const income = sumOf(breakdown.income);
  const expense = sumOf(breakdown.expense);
  const stats = { income, expense, net: income - expense, expenseRatio: income > 0 ? (expense / income) * 100 : 0 };
  const opened = openCategory && breakdown[openCategory.kind].find(item => item.name === openCategory.name);

  const getWalletName = (id?: string) => wallets.find(w => w.id === id)?.name ?? 'Ví đã xóa';
  const describeWallet = (t: Transaction) =>
    t.type === 'transfer' ? `${getWalletName(t.walletId)} → ${getWalletName(t.destinationWalletId)}` : getWalletName(t.walletId);

  const filterStyle: React.CSSProperties = {
    width: '100%',
    padding: '8px 28px 8px 12px',
    fontSize: '13px',
    fontWeight: 600,
    borderRadius: '10px',
    backgroundColor: 'var(--card-bg)',
    border: '1px solid var(--card-border)',
    color: 'var(--text-primary)',
    cursor: 'pointer'
  };

  return (
    <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px', animation: 'fadeIn 0.3s' }}>
      
      <div>
        <h2 style={{ fontSize: '20px', fontWeight: 700 }}>Thống kê chi tiêu</h2>
        <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Báo cáo tổng kết {periodName}</span>
      </div>

      {/* Filters */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr 1.4fr', gap: '8px' }}>
        <select aria-label="Năm" className="form-select" style={filterStyle} value={selectedYear} onChange={e => handleYearChange(Number(e.target.value))}>
          {years.map(year => <option key={year} value={year}>{year}</option>)}
        </select>
        <select aria-label="Tháng" className="form-select" style={filterStyle} value={selectedMonth} onChange={e => setSelectedMonth(Number(e.target.value))}>
          <option value={0}>Cả năm</option>
          {getMonths(selectedYear).map(month => <option key={month} value={month}>Tháng {month}</option>)}
        </select>
        <select aria-label="Ví" className="form-select" style={filterStyle} value={selectedWalletId} onChange={e => setSelectedWalletId(e.target.value)}>
          <option value="All">Tất cả ví</option>
          {wallets.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
      </div>

      {/* Summary Box */}
      <div style={{
        background: 'var(--card-bg)',
        borderRadius: '20px',
        padding: '20px',
        border: '1px solid var(--card-border)',
        display: 'flex',
        flexDirection: 'column',
        gap: '16px'
      }}>
        
        {/* Progress Bar Income vs Expense ratio */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px' }}>
            <span>TỶ LỆ CHI TIÊU / THU NHẬP</span>
            <span style={{ color: stats.expenseRatio > 100 ? 'var(--expense-color)' : 'var(--income-color)' }}>
              {stats.expenseRatio.toFixed(0)}%
            </span>
          </div>
          <div style={{ height: '8px', background: 'rgb(var(--overlay) / 0.05)', borderRadius: '4px', overflow: 'hidden' }}>
            <div style={{
              width: `${Math.min(stats.expenseRatio, 100)}%`,
              height: '100%',
              background: stats.expenseRatio > 80 ? 'var(--expense-color)' : 'var(--primary-fill)',
              borderRadius: '4px'
            }}></div>
          </div>
        </div>

        {/* Inflow vs Outflow grid */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          
          <div style={{ background: 'rgb(var(--overlay) / 0.02)', padding: '14px', borderRadius: '16px', border: '1px solid rgb(var(--overlay) / 0.03)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '6px' }}>
              <div style={{ width: '16px', height: '16px', borderRadius: '50%', background: 'var(--income-bg)', color: 'var(--income-color)', display: 'flex' }}>
                <TrendingUp size={10} style={{ margin: 'auto' }} />
              </div>
              TỔNG THU
            </div>
            <span style={{ fontSize: '16px', fontWeight: 700, color: 'var(--income-color)' }}>
              +{formatCurrency(stats.income)}
            </span>
          </div>

          <div style={{ background: 'rgb(var(--overlay) / 0.02)', padding: '14px', borderRadius: '16px', border: '1px solid rgb(var(--overlay) / 0.03)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '6px' }}>
              <div style={{ width: '16px', height: '16px', borderRadius: '50%', background: 'var(--expense-bg)', color: 'var(--expense-color)', display: 'flex' }}>
                <TrendingDown size={10} style={{ margin: 'auto' }} />
              </div>
              TỔNG CHI
            </div>
            <span style={{ fontSize: '16px', fontWeight: 700, color: 'var(--expense-color)' }}>
              -{formatCurrency(stats.expense)}
            </span>
          </div>

        </div>

        {/* Saving Summary */}
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          paddingTop: '12px', 
          borderTop: '1px solid rgb(var(--overlay) / 0.05)',
          fontSize: '14px',
          fontWeight: 600
        }}>
          <span style={{ color: 'var(--text-secondary)' }}>Tích lũy {periodName}:</span>
          <span style={{ color: stats.net >= 0 ? 'var(--income-color)' : 'var(--expense-color)' }}>
            {stats.net >= 0 ? '+' : ''}{formatCurrency(stats.net)}
          </span>
        </div>

      </div>

      {/* Categories */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <h3 style={{ fontSize: '15px', fontWeight: 700 }}>Danh mục Chi tiêu</h3>
        {breakdown.expense.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-secondary)', background: 'var(--card-bg)', borderRadius: '16px', border: '1px solid var(--card-border)' }}>
            Không có chi tiêu nào trong {periodName}.
          </div>
        ) : (
          <CategoryList items={breakdown.expense} kind="expense" onSelect={name => setOpenCategory({ kind: 'expense', name })} />
        )}
      </div>

      {breakdown.income.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 700 }}>Danh mục Thu nhập</h3>
          <CategoryList items={breakdown.income} kind="income" onSelect={name => setOpenCategory({ kind: 'income', name })} />
        </div>
      )}

      {openCategory && opened && (
        <div className="modal-overlay" onClick={() => setOpenCategory(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ minWidth: 0 }}>
                <h2 style={{ fontSize: '18px', fontWeight: 700, wordBreak: 'break-word' }}>{opened.name}</h2>
                <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  {opened.transactions.length} giao dịch trong {periodName}
                </span>
              </div>
              <button className="modal-close" onClick={() => setOpenCategory(null)} aria-label="Đóng">
                <X size={18} />
              </button>
            </div>

            <div style={{ fontSize: '24px', fontWeight: 800, color: `var(--${openCategory.kind}-color)`, marginBottom: '8px' }}>
              {openCategory.kind === 'income' ? '+' : '-'}{formatCurrency(opened.value)}
            </div>

            {opened.transactions.map(t => (
              <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '12px 0', borderTop: '1px solid rgb(var(--overlay) / 0.06)' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '14px', fontWeight: 600, wordBreak: 'break-word' }}>{t.description || t.category}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    {formatDate(t.date)}, {describeWallet(t)}
                  </div>
                </div>
                <span style={{ fontSize: '14px', fontWeight: 700, flexShrink: 0 }}>{formatCurrency(t.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  );
};
