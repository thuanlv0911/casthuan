import React, { useState, useEffect } from 'react';
import { PlusCircle, Trash2, ArrowRightLeft, X, Pencil, User, Coins, RefreshCw, History, CheckCircle2, ChevronDown, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCurrency } from '../utils/format';
import { allocateRepayment, groupDebts, isManuallyGrouped } from '../utils/debts';
import type { DebtGroup } from '../utils/debts';
import { DebtMergeModal } from '../components/DebtMergeModal';
import { SavingsPanel } from '../components/SavingsPanel';
import type { Wallet, Asset, Debt } from '../services/api';

interface RepayTarget {
  name: string;
  type: Debt['type'];
  amount: number;
  debts: Debt[];
}

export const Wallets: React.FC = () => {
  const {
    wallets, addWallet, updateWallet, deleteWallet, addTransaction,
    debts, addDebt, repayDebts, setDebtGroup, deleteDebt,
    assets, addAsset, updateAsset, deleteAsset, updateGoldPrices,
    savings, isReadOnly
  } = useApp();
  const activeSavingCount = savings.filter(s => s.status === 'active').length;
  const totalBalance = wallets.reduce((sum, w) => sum + w.balance, 0);

  // Calculate sub-totals for display
  const mbbankTotal = wallets.filter(w => w.name.toLowerCase().includes('mbbank')).reduce((sum, w) => sum + w.balance, 0);
  const techcomTotal = wallets.filter(w => w.name.toLowerCase().includes('techcombank')).reduce((sum, w) => sum + w.balance, 0);
  const tpbankTotal = wallets.filter(w => w.name.toLowerCase().includes('tpbank')).reduce((sum, w) => sum + w.balance, 0);
  const momoVnpayTotal = wallets.filter(w => w.name.toLowerCase().includes('momo') || w.name.toLowerCase().includes('vnpay') || w.type === 'e-wallet').reduce((sum, w) => sum + w.balance, 0);
  const tienMatLonTotal = wallets.filter(w => w.type === 'cash' && (w.name.toLowerCase().includes('lớn') || w.name.toLowerCase().includes('lon') || (!w.name.toLowerCase().includes('lẻ') && !w.name.toLowerCase().includes('nhỏ')))).reduce((sum, w) => sum + w.balance, 0);
  const tienLeNhoTotal = wallets.filter(w => w.type === 'cash' && (w.name.toLowerCase().includes('lẻ') || w.name.toLowerCase().includes('nhỏ'))).reduce((sum, w) => sum + w.balance, 0);

  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [showTransferModal, setShowTransferModal] = useState<boolean>(false);

  // Sub Tab State
  const [subTab, setSubTab] = useState<'wallets' | 'savings' | 'debts'>('wallets');
  const [savingTab, setSavingTab] = useState<'bank' | 'gold'>('bank');

  // Add Debt Form State
  const [showAddDebtModal, setShowAddDebtModal] = useState<boolean>(false);
  const [debtBorrower, setDebtBorrower] = useState<string>('');
  const [debtAmount, setDebtAmount] = useState<string>('');
  const [debtWalletId, setDebtWalletId] = useState<string>('');
  const [debtDesc, setDebtDesc] = useState<string>('');
  const [debtDate, setDebtDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [debtTab, setDebtTab] = useState<'loan' | 'borrow'>('loan');
  const [showPaidDebts, setShowPaidDebts] = useState<boolean>(false);
  const [expandedGroups, setExpandedGroups] = useState<string[]>([]);
  const [showMergeModal, setShowMergeModal] = useState<boolean>(false);
  const [newDebtType, setNewDebtType] = useState<'loan' | 'borrow'>('loan');

  // Repay Debt Form State
  const [showRepayModal, setShowRepayModal] = useState<boolean>(false);
  const [repayTarget, setRepayTarget] = useState<RepayTarget | null>(null);
  const [repayAmount, setRepayAmount] = useState<string>('');
  const [repayWalletId, setRepayWalletId] = useState<string>('');

  // Debt History Modal State
  const [showHistoryModal, setShowHistoryModal] = useState<boolean>(false);
  const [historyDebtItem, setHistoryDebtItem] = useState<any>(null);

  // Add Asset Form State
  const [showAddAssetModal, setShowAddAssetModal] = useState<boolean>(false);
  const [newAssetName, setNewAssetName] = useState<string>('Vàng SJC');
  const [newAssetUnit, setNewAssetUnit] = useState<string>('Chỉ');
  const [newAssetQuantity, setNewAssetQuantity] = useState<string>('');
  const [newAssetPricePerUnit, setNewAssetPricePerUnit] = useState<string>('');
  const [newAssetPurchasePricePerUnit, setNewAssetPurchasePricePerUnit] = useState<string>('');
  const [newAssetDate, setNewAssetDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [newAssetDesc, setNewAssetDesc] = useState<string>('');
  const [newAssetColor, setNewAssetColor] = useState<string>('#f59e0b');

  // Edit Asset Form State
  const [showEditAssetModal, setShowEditAssetModal] = useState<boolean>(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [editAssetName, setEditAssetName] = useState<string>('');
  const [editAssetUnit, setEditAssetUnit] = useState<string>('');
  const [editAssetQuantity, setEditAssetQuantity] = useState<string>('');
  const [editAssetPricePerUnit, setEditAssetPricePerUnit] = useState<string>('');
  const [editAssetPurchasePricePerUnit, setEditAssetPurchasePricePerUnit] = useState<string>('');
  const [editAssetDate, setEditAssetDate] = useState<string>('');
  const [editAssetDesc, setEditAssetDesc] = useState<string>('');
  const [editAssetColor, setEditAssetColor] = useState<string>('#f59e0b');
  const [isUpdatingGold, setIsUpdatingGold] = useState<boolean>(false);

  // Top-Up Form State
  const [showTopUpModal, setShowTopUpModal] = useState<boolean>(false);
  const [selectedWalletForTopUp, setSelectedWalletForTopUp] = useState<Wallet | null>(null);
  const [topUpAmount, setTopUpAmount] = useState<string>('');
  const [topUpDesc, setTopUpDesc] = useState<string>('Nạp tiền vào ví');

  // Edit Wallet Form State
  const [showEditModal, setShowEditModal] = useState<boolean>(false);
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);
  const [editWalletName, setEditWalletName] = useState<string>('');
  const [editWalletType, setEditWalletType] = useState<'cash' | 'bank' | 'e-wallet'>('bank');
  const [editWalletColor, setEditWalletColor] = useState<string>('#3b82f6');
  const [editWalletSubType, setEditWalletSubType] = useState<string>('MBBank');
  const [editWalletBalance, setEditWalletBalance] = useState<string>('');

  // Add Wallet Form State
  const [newWalletName, setNewWalletName] = useState<string>('MBBank');
  const [newWalletType, setNewWalletType] = useState<'cash' | 'bank' | 'e-wallet'>('bank');
  const [newWalletBalance, setNewWalletBalance] = useState<string>('');
  const [newWalletColor, setNewWalletColor] = useState<string>('#3b82f6');
  const [newWalletSubType, setNewWalletSubType] = useState<string>('MBBank');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Transfer Form State
  const [transferFrom, setTransferFrom] = useState<string>('');
  const [transferTo, setTransferTo] = useState<string>('');
  const [transferAmount, setTransferAmount] = useState<string>('');
  const [transferDesc, setTransferDesc] = useState<string>('Chuyển khoản nội bộ');
  const [transferDate, setTransferDate] = useState<string>(new Date().toISOString().split('T')[0]);

  const handleAddWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWalletName.trim()) return;

    const parsedBalance = parseFloat(newWalletBalance.replace(/[^0-9]/g, '')) || 0;
    setIsSubmitting(true);

    try {
      await addWallet({
        name: newWalletName.trim(),
        type: newWalletType,
        balance: parsedBalance,
        color: newWalletColor,
      });

      // Reset
      setNewWalletName('MBBank');
      setNewWalletType('bank');
      setNewWalletSubType('MBBank');
      setNewWalletBalance('');
      setNewWalletColor('#3b82f6');
      setShowAddModal(false);
    } catch (err: any) {
      alert(err.message || 'Lỗi khi thêm ví mới.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferFrom || !transferTo) {
      alert('Vui lòng chọn cả ví nguồn và ví nhận.');
      return;
    }
    if (transferFrom === transferTo) {
      alert('Ví nhận phải khác ví chuyển.');
      return;
    }

    const parsedAmount = parseFloat(transferAmount.replace(/[^0-9]/g, ''));
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      alert('Vui lòng nhập số tiền hợp lệ.');
      return;
    }

    setIsSubmitting(true);
    try {
      await addTransaction({
        type: 'transfer',
        amount: parsedAmount,
        category: 'Chuyển khoản',
        walletId: transferFrom,
        destinationWalletId: transferTo,
        date: transferDate,
        description: transferDesc.trim() || 'Chuyển tiền nội bộ',
      });

      setTransferAmount('');
      setShowTransferModal(false);
    } catch (err: any) {
      alert(err.message || 'Lỗi khi thực hiện giao dịch.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenTopUp = (w: Wallet) => {
    setSelectedWalletForTopUp(w);
    setTopUpAmount('');
    setTopUpDesc('Nạp tiền vào ví');
    setShowTopUpModal(true);
  };

  const handleTopUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWalletForTopUp) return;

    const parsedAmount = parseFloat(topUpAmount.replace(/[^0-9]/g, ''));
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      alert('Vui lòng nhập số tiền hợp lệ.');
      return;
    }

    setIsSubmitting(true);
    try {
      await addTransaction({
        type: 'income',
        amount: parsedAmount,
        category: 'Được tặng',
        walletId: selectedWalletForTopUp.id,
        date: new Date().toISOString().split('T')[0],
        description: topUpDesc.trim() || `Nạp tiền vào ${selectedWalletForTopUp.name}`,
      });

      setTopUpAmount('');
      setShowTopUpModal(false);
      setSelectedWalletForTopUp(null);
    } catch (err: any) {
      alert(err.message || 'Lỗi khi nạp tiền vào ví.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenEditWallet = (w: Wallet) => {
    setEditingWallet(w);
    setEditWalletName(w.name);
    setEditWalletType(w.type);
    setEditWalletColor(w.color);
    setEditWalletBalance(new Intl.NumberFormat('vi-VN').format(w.balance));

    // Guess subtype from name
    const n = w.name.toLowerCase();
    if (w.type === 'bank') {
      if (n.includes('tpbank')) setEditWalletSubType('TPBank');
      else if (n.includes('techcombank')) setEditWalletSubType('Techcombank');
      else setEditWalletSubType('MBBank');
    } else if (w.type === 'e-wallet') {
      if (n.includes('vnpay')) setEditWalletSubType('VNPay');
      else setEditWalletSubType('Momo');
    } else if (w.type === 'cash') {
      if (n.includes('tiền lẻ') || n.includes('nhỏ') || n.includes('lẻ')) setEditWalletSubType('Tiền lẻ (Nhỏ)');
      else setEditWalletSubType('Tiền mặt (Lớn)');
    }
    setShowEditModal(true);
  };

  const handleEditWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWallet || !editWalletName.trim()) return;

    // The input drops the minus sign, so keep the stored balance unless it was edited
    const isBalanceEdited = editWalletBalance !== new Intl.NumberFormat('vi-VN').format(editingWallet.balance);
    const parsedBalance = isBalanceEdited
      ? parseFloat(editWalletBalance.replace(/[^0-9]/g, '')) || 0
      : editingWallet.balance;
    setIsSubmitting(true);
    try {
      await updateWallet(editingWallet.id, {
        name: editWalletName.trim(),
        type: editWalletType,
        color: editWalletColor,
        balance: parsedBalance,
      });

      setShowEditModal(false);
      setEditingWallet(null);
    } catch (err: any) {
      alert(err.message || 'Lỗi khi cập nhật thông tin ví.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteWallet = async (id: string, name: string) => {
    if (window.confirm(`Bạn có chắc muốn xóa ví "${name}"? Thao tác này sẽ không xóa lịch sử giao dịch liên quan nhưng số dư ví sẽ mất.`)) {
      try {
        await deleteWallet(id);
      } catch (err: any) {
        alert(err.message || 'Lỗi khi xóa ví.');
      }
    }
  };



  useEffect(() => {
    if (wallets.length > 0) {
      if (!debtWalletId) setDebtWalletId(wallets[0].id);
      if (!repayWalletId) setRepayWalletId(wallets[0].id);
    }
  }, [wallets, debtWalletId, repayWalletId]);

  const handleAddDebtSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!debtBorrower.trim() || !debtWalletId) return;
    const parsedAmount = parseFloat(debtAmount.replace(/[^0-9]/g, '')) || 0;
    if (parsedAmount <= 0) {
      alert('Vui lòng nhập số tiền hợp lệ.');
      return;
    }

    setIsSubmitting(true);
    try {
      await addDebt({
        borrower: debtBorrower.trim(),
        amount: parsedAmount,
        walletId: debtWalletId,
        date: debtDate,
        description: debtDesc.trim(),
        status: 'pending',
        type: newDebtType
      });

      // Reset
      setDebtBorrower('');
      setDebtAmount('');
      setDebtDesc('');
      setShowAddDebtModal(false);
    } catch (err: any) {
      alert(err.message || 'Lỗi khi ghi nợ mới.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenRepayModal = (name: string, items: Debt[]) => {
    setRepayTarget({
      name,
      type: items[0].type,
      amount: items.reduce((sum, d) => sum + d.amount, 0),
      debts: items
    });
    setRepayAmount('');
    if (wallets.length > 0) {
      setRepayWalletId(wallets[0].id);
    }
    setShowRepayModal(true);
  };

  const handleOpenHistoryModal = (debt: any) => {
    setHistoryDebtItem(debt);
    setShowHistoryModal(true);
  };

  const handleRepayDebtSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repayTarget || !repayWalletId) return;
    const parsedAmount = parseFloat(repayAmount.replace(/[^0-9]/g, '')) || 0;
    if (parsedAmount <= 0) {
      alert('Vui lòng nhập số tiền hợp lệ.');
      return;
    }

    setIsSubmitting(true);
    try {
      await repayDebts(repayTarget.debts.map(d => d.id), parsedAmount, repayWalletId);

      setShowRepayModal(false);
      setRepayTarget(null);
      setRepayAmount('');
    } catch (err: any) {
      alert(err.message || 'Lỗi khi thu hồi nợ.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUngroupDebt = async (debt: Debt) => {
    try {
      await setDebtGroup([debt.id], '');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Lỗi khi tách khoản nợ.');
    }
  };

  const handleAutoUpdateGoldPrices = async () => {
    setIsUpdatingGold(true);
    try {
      const result = await updateGoldPrices();
      const skipped = result.skipped.length > 0 ? `\n\nChưa cập nhật:\n${result.skipped.join('\n')}` : '';
      if (result.updatedCount > 0) {
        alert(`Đã cập nhật thành công ${result.updatedCount} tài sản:\n` + result.details.join('\n\n') + skipped);
      } else {
        alert('Không tìm thấy tài sản nào phù hợp để cập nhật (Ví dụ: tên tài sản cần chứa chữ "SJC", "Nhẫn tròn", "9999", "24K", "Bạc"...).');
      }
    } catch (err: any) {
      alert(err.message || 'Lỗi khi cập nhật giá vàng từ website.');
    } finally {
      setIsUpdatingGold(false);
    }
  };

  const handleAddAssetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAssetName.trim() || !newAssetUnit.trim()) return;
    const parsedQty = parseFloat(newAssetQuantity.replace(/[^0-9.]/g, '')) || 0;
    const parsedPrice = parseFloat(newAssetPricePerUnit.replace(/[^0-9]/g, '')) || 0;
    const parsedPurchasePrice = parseFloat(newAssetPurchasePricePerUnit.replace(/[^0-9]/g, '')) || parsedPrice;

    if (parsedQty <= 0 || parsedPrice <= 0) {
      alert('Vui lòng nhập số lượng và giá trị hợp lệ.');
      return;
    }

    setIsSubmitting(true);
    try {
      await addAsset({
        name: newAssetName.trim(),
        unit: newAssetUnit.trim(),
        quantity: parsedQty,
        valuePerUnit: parsedPrice,
        purchasePricePerUnit: parsedPurchasePrice,
        date: newAssetDate,
        description: newAssetDesc.trim(),
        color: newAssetColor
      });

      // Reset
      setNewAssetName('Vàng SJC');
      setNewAssetUnit('Chỉ');
      setNewAssetQuantity('');
      setNewAssetPricePerUnit('');
      setNewAssetPurchasePricePerUnit('');
      setNewAssetDesc('');
      setShowAddAssetModal(false);
    } catch (err: any) {
      alert(err.message || 'Lỗi khi thêm tài sản.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenEditAsset = (asset: Asset) => {
    setEditingAsset(asset);
    setEditAssetName(asset.name);
    setEditAssetUnit(asset.unit);
    setEditAssetQuantity(asset.quantity.toString());
    setEditAssetPricePerUnit(new Intl.NumberFormat('vi-VN').format(asset.valuePerUnit));
    setEditAssetPurchasePricePerUnit(new Intl.NumberFormat('vi-VN').format(asset.purchasePricePerUnit || asset.valuePerUnit));
    setEditAssetDate(asset.date);
    setEditAssetDesc(asset.description);
    setEditAssetColor(asset.color);
    setShowEditAssetModal(true);
  };

  const handleEditAssetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAsset) return;
    if (!editAssetName.trim() || !editAssetUnit.trim()) return;
    const parsedQty = parseFloat(editAssetQuantity.replace(/[^0-9.]/g, '')) || 0;
    const parsedPrice = parseFloat(editAssetPricePerUnit.replace(/[^0-9]/g, '')) || 0;
    const parsedPurchasePrice = parseFloat(editAssetPurchasePricePerUnit.replace(/[^0-9]/g, '')) || parsedPrice;

    if (parsedQty <= 0 || parsedPrice <= 0) {
      alert('Vui lòng nhập số lượng và giá trị hợp lệ.');
      return;
    }

    setIsSubmitting(true);
    try {
      await updateAsset(editingAsset.id, {
        name: editAssetName.trim(),
        unit: editAssetUnit.trim(),
        quantity: parsedQty,
        valuePerUnit: parsedPrice,
        purchasePricePerUnit: parsedPurchasePrice,
        date: editAssetDate,
        description: editAssetDesc.trim(),
        color: editAssetColor
      });

      setShowEditAssetModal(false);
      setEditingAsset(null);
    } catch (err: any) {
      alert(err.message || 'Lỗi khi sửa tài sản.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAmountChange = (val: string, setter: (v: string) => void) => {
    const numeric = val.replace(/[^0-9]/g, '');
    if (numeric === '') {
      setter('');
      return;
    }
    setter(new Intl.NumberFormat('vi-VN').format(parseInt(numeric)));
  };

  // Preset Colors
  const COLORS = ['#3b82f6', '#10b981', '#d946ef', '#f59e0b', '#ef4444', '#6366f1', '#6b7280', '#ec4899'];

  return (
    <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px', animation: 'fadeIn 0.3s' }}>

      {/* Header */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '20px', fontWeight: 700 }}>Ví & Ngân hàng</h2>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Quản lý nguồn tài chính của bạn</span>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            className="write-action"
            onClick={() => {
              if (wallets.length >= 2) {
                setTransferFrom(wallets[0].id);
                setTransferTo(wallets[1].id);
                setShowTransferModal(true);
              } else {
                alert('Bạn cần ít nhất 2 ví để thực hiện chuyển khoản.');
              }
            }}
            style={{
              background: 'rgb(var(--overlay) / 0.05)',
              border: '1px solid var(--card-border)',
              color: 'var(--text-primary)',
              padding: '10px 12px',
              borderRadius: '12px',
              fontSize: '13px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer'
            }}
          >
            <ArrowRightLeft size={15} /> Chuyển ví
          </button>
          <button
            className="write-action"
              onClick={() => setShowAddModal(true)}
            style={{
              background: 'var(--primary-fill)',
              border: 'none',
              color: 'var(--on-primary)',
              padding: '10px 12px',
              borderRadius: '12px',
              fontSize: '13px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              boxShadow: '0 4px 12px var(--primary-glow)'
            }}
          >
            <PlusCircle size={15} /> Thêm ví
          </button>
        </div>
      </div>

      {/* Sub Tab Navigation */}
      <div style={{
        display: 'flex',
        background: 'rgb(var(--overlay) / 0.05)',
        borderRadius: '12px',
        padding: '4px',
        gap: '4px',
        marginTop: '8px',
        marginBottom: '8px'
      }}>
        <button
          type="button"
          onClick={() => setSubTab('wallets')}
          style={{
            flex: 1,
            background: subTab === 'wallets' ? 'rgb(var(--overlay) / 0.1)' : 'transparent',
            border: 'none',
            color: 'var(--text-primary)',
            padding: '8px 4px',
            borderRadius: '8px',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'background 0.2s',
            whiteSpace: 'nowrap'
          }}
        >
          💳 Ví & Ngân hàng
        </button>
        <button
          type="button"
          onClick={() => setSubTab('savings')}
          style={{
            flex: 1,
            background: subTab === 'savings' ? 'rgb(var(--overlay) / 0.1)' : 'transparent',
            border: 'none',
            color: 'var(--text-primary)',
            padding: '8px 4px',
            borderRadius: '8px',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'background 0.2s',
            whiteSpace: 'nowrap'
          }}
        >
          🐷 Tiết kiệm ({activeSavingCount + assets.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('debts')}
          style={{
            flex: 1,
            background: subTab === 'debts' ? 'rgb(var(--overlay) / 0.1)' : 'transparent',
            border: 'none',
            color: 'var(--text-primary)',
            padding: '8px 4px',
            borderRadius: '8px',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'background 0.2s',
            whiteSpace: 'nowrap'
          }}
        >
          📓 Sổ nợ ({debts.filter(d => d.status !== 'paid').length})
        </button>
      </div>

      {subTab === 'savings' && (
        <div style={{
          display: 'flex',
          background: 'rgb(var(--overlay) / 0.05)',
          borderRadius: '12px',
          padding: '4px',
          gap: '4px'
        }}>
          {([
            ['bank', `🏦 Gửi ngân hàng (${activeSavingCount})`],
            ['gold', `🪙 Vàng (${assets.length})`]
          ] as const).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              aria-pressed={savingTab === tab}
              onClick={() => setSavingTab(tab)}
              style={{
                flex: 1,
                background: savingTab === tab ? 'var(--primary-glow)' : 'transparent',
                border: 'none',
                color: savingTab === tab ? 'var(--primary)' : 'var(--text-secondary)',
                padding: '8px 4px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {subTab === 'wallets' ? (
        <>
          {/* Total Balance Panel */}
          <div style={{
            background: 'var(--card-bg)',
            border: '1px solid var(--card-border)',
            borderRadius: '16px',
            padding: '16px 20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
          }}>
            <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600, letterSpacing: '0.05em' }}>TỔNG TIỀN TẤT CẢ VÍ</span>
            <span style={{ fontSize: '20px', fontWeight: 800, color: 'var(--income-color)' }}>{formatCurrency(totalBalance)}</span>
          </div>

          {/* Sub-totals Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: '10px',
          }}>
            <div style={{ background: 'rgb(var(--overlay) / 0.02)', border: '1px solid var(--card-border)', borderRadius: '12px', padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '9px', color: 'var(--text-secondary)', fontWeight: 600 }}>💵 TIỀN LẺ (NHỎ)</span>
              <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>{formatCurrency(tienLeNhoTotal)}</span>
            </div>
            <div style={{ background: 'rgb(var(--overlay) / 0.02)', border: '1px solid var(--card-border)', borderRadius: '12px', padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '9px', color: 'var(--text-secondary)', fontWeight: 600 }}>🏦 TPBANK</span>
              <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>{formatCurrency(tpbankTotal)}</span>
            </div>
            <div style={{ background: 'rgb(var(--overlay) / 0.02)', border: '1px solid var(--card-border)', borderRadius: '12px', padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '9px', color: 'var(--text-secondary)', fontWeight: 600 }}>🏦 MBBANK</span>
              <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>{formatCurrency(mbbankTotal)}</span>
            </div>
            <div style={{ background: 'rgb(var(--overlay) / 0.02)', border: '1px solid var(--card-border)', borderRadius: '12px', padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '9px', color: 'var(--text-secondary)', fontWeight: 600 }}>🏦 TECHCOMBANK</span>
              <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>{formatCurrency(techcomTotal)}</span>
            </div>
            <div style={{ background: 'rgb(var(--overlay) / 0.02)', border: '1px solid var(--card-border)', borderRadius: '12px', padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '9px', color: 'var(--text-secondary)', fontWeight: 600 }}>📱 MOMO & VNPAY</span>
              <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>{formatCurrency(momoVnpayTotal)}</span>
            </div>
            <div style={{ background: 'rgb(var(--overlay) / 0.02)', border: '1px solid var(--card-border)', borderRadius: '12px', padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '9px', color: 'var(--text-secondary)', fontWeight: 600 }}>💵 TIỀN MẶT LỚN</span>
              <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary)' }}>{formatCurrency(tienMatLonTotal)}</span>
            </div>
          </div>

          {/* Cards List Layout */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {wallets.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-secondary)', background: 'var(--card-bg)', borderRadius: '16px', border: '1px solid var(--card-border)' }}>
                Chưa có tài khoản ví nào được tạo. Hãy thêm ví mới ngay!
              </div>
            ) : (
              wallets.map(w => (
                <div
                  key={w.id}
                  onClick={isReadOnly ? undefined : () => handleOpenTopUp(w)}
                  style={{
                    background: `linear-gradient(135deg, ${w.color}dd 0%, ${w.color} 100%)`,
                    borderRadius: '20px',
                    padding: '20px',
                    color: '#fff',
                    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.25)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    height: '140px',
                    position: 'relative',
                    overflow: 'hidden',
                    border: '1px solid rgba(255,255,255,0.1)',
                    cursor: 'pointer'
                  }}
                >
                  {/* Card Holographic Glow circles */}
                  <div style={{
                    position: 'absolute',
                    top: '-20px',
                    right: '-20px',
                    width: '100px',
                    height: '100px',
                    background: '#fff',
                    opacity: 0.1,
                    borderRadius: '50%'
                  }}></div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', zIndex: 1 }}>
                    <div>
                      <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0, textShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>{w.name}</h3>
                      <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', opacity: 0.8 }}>
                        {w.type === 'bank' ? '🏦 Ngân hàng' : w.type === 'e-wallet' ? '📱 Ví điện tử' : '💵 Tiền mặt'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEditWallet(w);
                        }}
                        style={{
                          background: 'rgba(255,255,255,0.15)',
                          border: 'none',
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          color: '#fff',
                          transition: 'background 0.2s'
                        }}
                        className="card-edit"
                      >
                        <Pencil size={14} />
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteWallet(w.id, w.name);
                        }}
                        style={{
                          background: 'rgba(255,255,255,0.15)',
                          border: 'none',
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          color: '#fff',
                          transition: 'background 0.2s'
                        }}
                        className="card-delete"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', zIndex: 1 }}>
                    <span style={{ fontSize: '24px', fontWeight: 800 }}>
                      {formatCurrency(w.balance)}
                    </span>
                    <span style={{ fontSize: '12px', opacity: 0.6, fontFamily: 'var(--font-mono)' }}>
                      **** **** {w.id.slice(-4)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      ) : subTab === 'savings' && savingTab === 'gold' ? (
        <>
          {/* Total Asset Valuation Panel */}
          <div style={{
            background: 'linear-gradient(135deg, #eab308 0%, #ca8a04 100%)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '16px',
            padding: '16px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            color: '#fff',
            boxShadow: '0 4px 12px rgba(234,179,8,0.2)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, letterSpacing: '0.05em', opacity: 0.95 }}>TỔNG GIÁ TRỊ TÀI SẢN</span>
              <span style={{ fontSize: '20px', fontWeight: 800 }}>
                {formatCurrency(assets.reduce((sum, a) => sum + (a.quantity * a.valuePerUnit), 0))}
              </span>
            </div>

            {/* Total P&L row */}
            {(() => {
              const totalPurchase = assets.reduce((sum, a) => sum + (a.quantity * (a.purchasePricePerUnit || a.valuePerUnit)), 0);
              const totalCurrent = assets.reduce((sum, a) => sum + (a.quantity * a.valuePerUnit), 0);
              const totalProfit = totalCurrent - totalPurchase;
              const totalPercent = totalPurchase > 0 ? (totalProfit / totalPurchase) * 100 : 0;

              if (totalProfit > 0) {
                return (
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '11px',
                    background: 'rgba(6, 78, 59, 0.55)',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    marginTop: '2px'
                  }}>
                    <span style={{ opacity: 0.95, fontWeight: 600 }}>TỔNG LÃI TÍCH LŨY:</span>
                    <strong style={{ color: '#34d399', fontSize: '12px', fontWeight: 800 }}>
                      +{formatCurrency(totalProfit)} (+{totalPercent.toFixed(1)}%) ▲
                    </strong>
                  </div>
                );
              } else if (totalProfit < 0) {
                return (
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '11px',
                    background: 'rgba(127, 29, 29, 0.55)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    marginTop: '2px'
                  }}>
                    <span style={{ opacity: 0.95, fontWeight: 600 }}>TỔNG LỖ TẠM TÍNH:</span>
                    <strong style={{ color: '#f87171', fontSize: '12px', fontWeight: 800 }}>
                      {formatCurrency(totalProfit)} ({totalPercent.toFixed(1)}%) ▼
                    </strong>
                  </div>
                );
              } else {
                return (
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '11px',
                    background: 'rgba(0, 0, 0, 0.25)',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    marginTop: '2px'
                  }}>
                    <span style={{ opacity: 0.95, fontWeight: 600 }}>TỔNG CHÊNH LỆCH:</span>
                    <strong style={{ color: 'rgba(255,255,255,0.95)', fontSize: '12px', fontWeight: 800 }}>
                      Hòa vốn (0%)
                    </strong>
                  </div>
                );
              }
            })()}
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="write-action"
              onClick={() => setShowAddAssetModal(true)}
              style={{
                background: 'var(--primary-fill)',
                border: 'none',
                color: 'var(--on-primary)',
                padding: '12px',
                borderRadius: '12px',
                fontSize: '13px',
                fontWeight: 600,
                flex: 1,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                boxShadow: '0 4px 12px var(--primary-glow)'
              }}
            >
              <PlusCircle size={15} /> Thêm tài sản mới
            </button>

            <button
              type="button"
              className="write-action"
              onClick={handleAutoUpdateGoldPrices}
              disabled={isUpdatingGold}
              style={{
                background: 'rgba(234, 179, 8, 0.1)',
                border: '1px solid rgba(234, 179, 8, 0.3)',
                color: 'var(--gold)',
                padding: '12px',
                borderRadius: '12px',
                fontSize: '13px',
                fontWeight: 600,
                flex: 1,
                cursor: isUpdatingGold ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                opacity: isUpdatingGold ? 0.7 : 1
              }}
            >
              <RefreshCw size={15} className={isUpdatingGold ? 'animate-spin' : ''} />
              {isUpdatingGold ? 'Đang cập nhật...' : 'Cập nhật giá vàng'}
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '4px' }}>
            {assets.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-secondary)', background: 'var(--card-bg)', borderRadius: '16px', border: '1px solid var(--card-border)' }}>
                Hiện chưa có tài sản khác nào. Hãy thêm ngay!
              </div>
            ) : (
              assets.map(a => (
                <div
                  key={a.id}
                  style={{
                    background: `linear-gradient(135deg, ${a.color}dd 0%, ${a.color} 100%)`,
                    borderRadius: '20px',
                    padding: '20px',
                    color: '#fff',
                    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.25)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    minHeight: '160px',
                    position: 'relative',
                    overflow: 'hidden',
                    border: '1px solid rgba(255,255,255,0.1)'
                  }}
                >
                  {/* Holographic Glow circles */}
                  <div style={{
                    position: 'absolute',
                    top: '-20px',
                    right: '-20px',
                    width: '100px',
                    height: '100px',
                    background: '#fff',
                    opacity: 0.1,
                    borderRadius: '50%'
                  }}></div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', zIndex: 1 }}>
                    <div>
                      <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0, textShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>{a.name}</h3>
                      <span style={{ fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.05em', opacity: 0.9 }}>
                        Số lượng: <strong>{a.quantity}</strong> {a.unit}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        className="write-action"
              onClick={() => handleOpenEditAsset(a)}
                        style={{
                          background: 'rgba(255,255,255,0.15)',
                          border: 'none',
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          color: '#fff',
                          transition: 'background 0.2s'
                        }}
                      >
                        <Pencil size={14} />
                      </button>

                      <button
                        type="button"
                        className="write-action card-delete"
                        onClick={() => {
                          if (window.confirm(`Bạn có chắc muốn xóa tài sản "${a.name}"?`)) {
                            deleteAsset(a.id);
                          }
                        }}
                        style={{
                          background: 'rgba(255,255,255,0.15)',
                          border: 'none',
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          color: '#fff',
                          transition: 'background 0.2s'
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Price Comparison Row */}
                  <div style={{ display: 'flex', gap: '16px', margin: '12px 0', fontSize: '11px', opacity: 0.95, zIndex: 1 }}>
                    <div>
                      <span style={{ opacity: 0.7 }}>Đơn giá mua:</span> <br />
                      <strong style={{ fontSize: '12px' }}>{formatCurrency(a.purchasePricePerUnit || a.valuePerUnit)}</strong>
                    </div>
                    <div style={{ borderLeft: '1px solid rgba(255,255,255,0.2)', paddingLeft: '16px' }}>
                      <span style={{ opacity: 0.7 }}>Đơn giá hiện tại:</span> <br />
                      <strong style={{ fontSize: '12px' }}>{formatCurrency(a.valuePerUnit)}</strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', zIndex: 1, marginTop: '4px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontSize: '10px', opacity: 0.7 }}>Giá trị quy đổi hiện tại:</span>
                      <span style={{ fontSize: '18px', fontWeight: 800 }}>
                        {formatCurrency(a.quantity * a.valuePerUnit)}
                      </span>
                    </div>

                    {/* P&L Badge */}
                    {(() => {
                      const pPrice = a.purchasePricePerUnit || a.valuePerUnit;
                      const profit = (a.valuePerUnit - pPrice) * a.quantity;
                      const percent = pPrice > 0 ? ((a.valuePerUnit - pPrice) / pPrice) * 100 : 0;

                      if (profit > 0) {
                        return (
                          <div style={{
                            background: '#10b981',
                            borderRadius: '8px',
                            padding: '4px 8px',
                            fontSize: '11px',
                            fontWeight: 700,
                            color: '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '3px',
                            boxShadow: '0 2px 6px rgba(16,185,129,0.3)'
                          }}>
                            Lãi: +{formatCurrency(profit)} (+{percent.toFixed(1)}%) ▲
                          </div>
                        );
                      } else if (profit < 0) {
                        return (
                          <div style={{
                            background: '#ef4444',
                            borderRadius: '8px',
                            padding: '4px 8px',
                            fontSize: '11px',
                            fontWeight: 700,
                            color: '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '3px',
                            boxShadow: '0 2px 6px rgba(239,68,68,0.3)'
                          }}>
                            Lỗ: {formatCurrency(profit)} ({percent.toFixed(1)}%) ▼
                          </div>
                        );
                      } else {
                        return (
                          <div style={{
                            background: 'rgba(255, 255, 255, 0.25)',
                            borderRadius: '8px',
                            padding: '4px 8px',
                            fontSize: '11px',
                            fontWeight: 700,
                            color: '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '3px'
                          }}>
                            Hòa vốn (0%)
                          </div>
                        );
                      }
                    })()}
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      ) : subTab === 'savings' ? (
        <SavingsPanel />
      ) : (
        <>
          {/* Sub-tab: Loan vs Borrow */}
          <div style={{
            display: 'flex',
            background: 'rgb(var(--overlay) / 0.05)',
            borderRadius: '12px',
            padding: '4px',
            gap: '4px',
            marginBottom: '16px'
          }}>
            <button
              type="button"
              onClick={() => setDebtTab('loan')}
              style={{
                flex: 1,
                background: debtTab === 'loan' ? 'rgba(245, 158, 11, 0.15)' : 'transparent',
                border: 'none',
                color: debtTab === 'loan' ? 'var(--warning)' : 'var(--text-secondary)',
                padding: '8px 4px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >
              🤝 Cho vay
            </button>
            <button
              type="button"
              onClick={() => setDebtTab('borrow')}
              style={{
                flex: 1,
                background: debtTab === 'borrow' ? 'rgba(239, 68, 68, 0.15)' : 'transparent',
                border: 'none',
                color: debtTab === 'borrow' ? 'var(--danger)' : 'var(--text-secondary)',
                padding: '8px 4px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >
              💸 Vay nợ
            </button>
          </div>

          {/* Total Debt Panel */}
          {debtTab === 'loan' ? (
            <div style={{
              background: 'var(--card-bg)',
              border: '1px solid var(--card-border)',
              borderRadius: '16px',
              padding: '16px 20px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
            }}>
              <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600, letterSpacing: '0.05em' }}>TỔNG TIỀN CHO VAY (CHƯA THU)</span>
              <span style={{ fontSize: '20px', fontWeight: 800, color: 'var(--warning)' }}>
                {formatCurrency(debts.filter(d => d.type !== 'borrow').reduce((sum, d) => sum + d.amount, 0))}
              </span>
            </div>
          ) : (
            <div style={{
              background: 'var(--card-bg)',
              border: '1px solid var(--card-border)',
              borderRadius: '16px',
              padding: '16px 20px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
            }}>
              <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600, letterSpacing: '0.05em' }}>TỔNG TIỀN ĐANG NỢ (CHƯA TRẢ)</span>
              <span style={{ fontSize: '20px', fontWeight: 800, color: 'var(--danger)' }}>
                {formatCurrency(debts.filter(d => d.type === 'borrow').reduce((sum, d) => sum + d.amount, 0))}
              </span>
            </div>
          )}

          <button
            type="button"
            className="write-action"
            onClick={() => {
              setNewDebtType(debtTab);
              setShowAddDebtModal(true);
            }}
            style={{
              background: debtTab === 'loan' ? 'var(--primary-fill)' : '#ef4444',
              border: 'none',
              color: debtTab === 'loan' ? 'var(--on-primary)' : '#fff',
              padding: '12px',
              borderRadius: '12px',
              fontSize: '13px',
              fontWeight: 600,
              width: '100%',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              boxShadow: debtTab === 'loan' ? '0 4px 12px var(--primary-glow)' : '0 4px 12px rgba(239, 68, 68, 0.2)'
            }}
          >
            <PlusCircle size={15} /> {debtTab === 'loan' ? 'Ghi nợ mới (Cho vay)' : 'Ghi nợ mới (Đi vay)'}
          </button>

          {(() => {
            const filteredDebts = debts.filter(d => debtTab === 'loan' ? (d.type !== 'borrow') : (d.type === 'borrow'));
            const pendingDebts = filteredDebts.filter(d => d.status !== 'paid');
            const paidDebts = filteredDebts.filter(d => d.status === 'paid');
            const pendingGroups = groupDebts(pendingDebts);

            const renderDebt = (d: Debt) => {
              const w = wallets.find(wallet => wallet.id === d.walletId);
              const isBorrow = d.type === 'borrow';
              const isPaid = d.status === 'paid';
              return (
                <div
                  key={d.id}
                  style={{
                    background: 'var(--card-bg)',
                    border: '1px solid var(--card-border)',
                    borderRadius: '16px',
                    padding: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
                  }}
                >
                  {/* Top Section: Borrower Info */}
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                    <div style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '50%',
                      background: isBorrow ? 'rgba(239, 68, 68, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                      color: isBorrow ? 'var(--danger)' : 'var(--warning)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      <User size={20} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: 1, minWidth: 0 }}>
                      <span style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {isBorrow ? `Chủ nợ: ${d.borrower}` : d.borrower}
                      </span>
                      <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                        {isBorrow ? 'Ngày vay:' : 'Ngày cho vay:'} {d.date}
                      </span>
                      {d.description && (
                        <span style={{ 
                          fontSize: '11px', 
                          color: 'var(--text-secondary)', 
                          wordBreak: 'break-word',
                          marginTop: '4px'
                        }}>
                          Ghi chú: <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{d.description}</span>
                        </span>
                      )}
                      {!isPaid && isManuallyGrouped(d) && (
                        <button
                          type="button"
                          className="write-action"
              onClick={() => handleUngroupDebt(d)}
                          style={{
                            alignSelf: 'flex-start',
                            background: 'none',
                            border: 'none',
                            color: 'var(--primary)',
                            padding: '4px 0',
                            fontSize: '12px',
                            fontWeight: 600,
                            fontFamily: 'var(--font-sans)',
                            cursor: 'pointer'
                          }}
                        >
                          Tách khỏi "{d.groupName}"
                        </button>
                      )}
                      {w ? (
                        <span style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>
                          {isBorrow ? 'Nhận vào ví:' : 'Nguồn xuất:'} <strong style={{ color: w.color }}>{w.name}</strong>
                        </span>
                      ) : (
                        <span style={{ fontSize: '10px', color: 'var(--text-secondary)' }}>
                          {isBorrow ? 'Nhận tiền:' : 'Nguồn xuất:'} <em>Không qua ví</em>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Divider */}
                  <div style={{ borderTop: '1px solid rgb(var(--overlay) / 0.05)' }}></div>

                  {/* Bottom Section: Amount & Actions */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    {isPaid ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span style={{ fontSize: '17px', fontWeight: 800, color: 'var(--text-secondary)' }}>
                          {formatCurrency(d.originalAmount ?? d.amount)}
                        </span>
                        <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--income-color)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <CheckCircle2 size={12} /> Trả xong {d.repayments?.[d.repayments.length - 1]?.date}
                        </span>
                      </div>
                    ) : (
                      <span style={{ fontSize: '17px', fontWeight: 800, color: isBorrow ? 'var(--danger)' : 'var(--warning)' }}>
                        {formatCurrency(d.amount)}
                      </span>
                    )}
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {!isPaid && (
                        <button
                          type="button"
                          className="write-action"
              onClick={() => handleOpenRepayModal(d.borrower, [d])}
                          style={{
                            background: 'rgba(16, 185, 129, 0.1)',
                            color: 'var(--income-color)',
                            border: 'none',
                            padding: '6px 12px',
                            borderRadius: '20px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            fontSize: '12px',
                            fontWeight: 600
                          }}
                          title={isBorrow ? 'Trả nợ' : 'Thu hồi nợ'}
                        >
                          <Coins size={14} />
                          <span>{isBorrow ? 'Trả nợ' : 'Thu hồi'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenHistoryModal(d)}
                        style={{
                          background: 'var(--primary-glow)',
                          color: 'var(--primary)',
                          border: 'none',
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          transition: 'all 0.2s'
                        }}
                        title="Xem lịch sử trả nợ"
                      >
                        <History size={14} />
                      </button>
                      <button
                        type="button"
                        className="write-action"
                        onClick={() => {
                          if (window.confirm('Bạn có chắc chắn muốn xóa khoản nợ này khỏi sổ ghi nợ? Thao tác này sẽ không tạo giao dịch hoàn trả tiền ví.')) {
                            deleteDebt(d.id);
                          }
                        }}
                        style={{
                          background: 'rgba(239, 68, 68, 0.1)',
                          color: 'var(--danger)',
                          border: 'none',
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          transition: 'all 0.2s'
                        }}
                        title="Xóa khoản nợ"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            };

            // One card per person, with their separate debts folded inside
            const renderGroup = (group: DebtGroup) => {
              if (group.debts.length === 1) return renderDebt(group.debts[0]);

              const isBorrow = debtTab === 'borrow';
              const color = isBorrow ? 'var(--danger)' : 'var(--warning)';
              const groupId = `${debtTab}:${group.key}`;
              const isExpanded = expandedGroups.includes(groupId);
              return (
                <div key={group.key} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{
                    background: 'var(--card-bg)',
                    border: '1px solid var(--card-border)',
                    borderRadius: '16px',
                    padding: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px'
                  }}>
                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                      <div style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '50%',
                        background: isBorrow ? 'rgba(239, 68, 68, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                        color,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}>
                        <Users size={20} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '15px', fontWeight: 700, wordBreak: 'break-word' }}>
                          {isBorrow ? `Chủ nợ: ${group.name}` : group.name}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                          {group.debts.length} khoản, từ {group.debts[0].date}
                        </div>
                      </div>
                      <span style={{ fontSize: '17px', fontWeight: 800, color, flexShrink: 0 }}>
                        {formatCurrency(group.total)}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgb(var(--overlay) / 0.05)', paddingTop: '12px' }}>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => setExpandedGroups(prev => isExpanded ? prev.filter(k => k !== groupId) : [...prev, groupId])}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-secondary)',
                          padding: '6px 0',
                          fontSize: '12px',
                          fontWeight: 600,
                          fontFamily: 'var(--font-sans)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                      >
                        {isExpanded ? 'Ẩn từng khoản' : 'Xem từng khoản'}
                        <ChevronDown size={14} style={{ transform: isExpanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                      </button>
                      <button
                        type="button"
                        className="write-action"
              onClick={() => handleOpenRepayModal(group.name, group.debts)}
                        style={{
                          background: 'rgba(16, 185, 129, 0.1)',
                          color: 'var(--income-color)',
                          border: 'none',
                          padding: '6px 12px',
                          borderRadius: '20px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          cursor: 'pointer',
                          fontSize: '12px',
                          fontWeight: 600
                        }}
                      >
                        <Coins size={14} />
                        <span>{isBorrow ? 'Trả gộp' : 'Thu gộp'}</span>
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingLeft: '16px' }}>
                      {group.debts.map(renderDebt)}
                    </div>
                  )}
                </div>
              );
            };

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}>
                {pendingGroups.length > 1 && (
                  <button
                    type="button"
                    className="write-action"
              onClick={() => setShowMergeModal(true)}
                    style={{
                      alignSelf: 'flex-end',
                      background: 'none',
                      border: 'none',
                      color: 'var(--primary)',
                      padding: '4px',
                      fontSize: '13px',
                      fontWeight: 600,
                      fontFamily: 'var(--font-sans)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Users size={14} /> Gộp người
                  </button>
                )}
                {showMergeModal && (
                  <DebtMergeModal
                    groups={pendingGroups}
                    onClose={() => setShowMergeModal(false)}
                    onMerge={setDebtGroup}
                  />
                )}
                {pendingDebts.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-secondary)', background: 'var(--card-bg)', borderRadius: '16px', border: '1px solid var(--card-border)' }}>
                    {debtTab === 'loan' ? 'Hiện không có khoản cho vay nào chưa thu.' : 'Hiện không có khoản vay nào chưa trả.'}
                  </div>
                ) : (
                  pendingGroups.map(renderGroup)
                )}

                {/* Paid-off debts, kept for their history */}
                {paidDebts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowPaidDebts(prev => !prev)}
                    aria-expanded={showPaidDebts}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-secondary)',
                      padding: '8px 4px',
                      fontSize: '13px',
                      fontWeight: 600,
                      fontFamily: 'var(--font-sans)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                  >
                    <span>Đã tất toán ({paidDebts.length})</span>
                    <ChevronDown size={16} style={{ transform: showPaidDebts ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                  </button>
                )}
                {showPaidDebts && paidDebts.map(renderDebt)}
              </div>
            );
          })()}
        </>
      )}

      {/* Add Wallet Modal Overlay */}
      {showAddModal && (
        <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2 style={{ fontSize: '18px', fontWeight: 700 }}>Thêm tài khoản mới</h2>
              <button className="modal-close" onClick={() => setShowAddModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddWallet}>

              {/* Wallet Name */}
              <div className="form-group">
                <label>TÊN VÍ / NGÂN HÀNG</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Vietcombank, Momo, Tiền mặt..."
                  value={newWalletName}
                  onChange={e => setNewWalletName(e.target.value)}
                  className="form-input"
                  required
                  autoFocus
                />
              </div>

              {/* Wallet Type */}
              <div className="form-group">
                <label>LOẠI HÌNH TÀI KHOẢN</label>
                <select
                  value={newWalletType}
                  onChange={e => {
                    const val = e.target.value as 'bank' | 'e-wallet' | 'cash';
                    setNewWalletType(val);
                    if (val === 'bank') {
                      setNewWalletSubType('MBBank');
                      setNewWalletName('MBBank');
                    } else if (val === 'e-wallet') {
                      setNewWalletSubType('Momo');
                      setNewWalletName('Momo');
                    } else if (val === 'cash') {
                      setNewWalletSubType('Tiền mặt (Lớn)');
                      setNewWalletName('Tiền mặt (Lớn)');
                    }
                  }}
                  className="form-select"
                >
                  <option value="bank">🏦 Ngân hàng (Bank)</option>
                  <option value="e-wallet">📱 Ví điện tử (E-Wallet)</option>
                  <option value="cash">💵 Tiền mặt (Cash)</option>
                </select>
              </div>

              {/* Wallet Sub-Type */}
              <div className="form-group">
                <label>
                  {newWalletType === 'bank' ? 'CHI TIẾT NGÂN HÀNG' : newWalletType === 'e-wallet' ? 'CHI TIẾT VÍ ĐIỆN TỬ' : 'CHI TIẾT TIỀM MẶT'}
                </label>
                {newWalletType === 'bank' && (
                  <select
                    value={newWalletSubType}
                    onChange={e => {
                      setNewWalletSubType(e.target.value);
                      setNewWalletName(e.target.value);
                    }}
                    className="form-select"
                  >
                    <option value="MBBank">🏦 MBBank</option>
                    <option value="TPBank">🏦 TPBank</option>
                    <option value="Techcombank">🏦 Techcombank</option>
                  </select>
                )}
                {newWalletType === 'e-wallet' && (
                  <select
                    value={newWalletSubType}
                    onChange={e => {
                      setNewWalletSubType(e.target.value);
                      setNewWalletName(e.target.value);
                    }}
                    className="form-select"
                  >
                    <option value="Momo">📱 Momo</option>
                    <option value="VNPay">📱 VNPay</option>
                  </select>
                )}
                {newWalletType === 'cash' && (
                  <select
                    value={newWalletSubType}
                    onChange={e => {
                      setNewWalletSubType(e.target.value);
                      setNewWalletName(e.target.value);
                    }}
                    className="form-select"
                  >
                    <option value="Tiền mặt (Lớn)">💵 Tiền mặt (Lớn)</option>
                    <option value="Tiền lẻ (Nhỏ)">💵 Tiền lẻ (Nhỏ)</option>
                  </select>
                )}
              </div>

              {/* Initial Balance */}
              <div className="form-group">
                <label>SỐ DƯ BAN ĐẦU (VND)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0đ"
                  value={newWalletBalance}
                  onChange={e => handleAmountChange(e.target.value, setNewWalletBalance)}
                  className="form-input"
                />
              </div>

              {/* Theme Color Picker */}
              <div className="form-group">
                <label>MÀU SẮC CHỦ ĐẠO THẺ</label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                  {COLORS.map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewWalletColor(c)}
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        background: c,
                        border: newWalletColor === c ? '3px solid var(--text-primary)' : 'none',
                        boxShadow: newWalletColor === c ? '0 0 10px rgba(0,0,0,0.5)' : 'none',
                        cursor: 'pointer',
                        transition: 'all 0.1s'
                      }}
                    ></button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="button-primary"
                style={{ width: '100%', padding: '14px', marginTop: '16px' }}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Đang tạo...' : 'Tạo tài khoản ví'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Funds Modal Overlay */}
      {showTransferModal && (
        <div className="modal-overlay" onClick={() => setShowTransferModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2 style={{ fontSize: '18px', fontWeight: 700 }}>Chuyển ví nội bộ</h2>
              <button className="modal-close" onClick={() => setShowTransferModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleTransfer}>

              {/* Select Source and Target */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
                <div className="form-group">
                  <label>TỪ VÍ (NGUỒN)</label>
                  <select
                    value={transferFrom}
                    onChange={e => setTransferFrom(e.target.value)}
                    className="form-select"
                  >
                    {wallets.map(w => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>ĐẾN VÍ (ĐÍCH)</label>
                  <select
                    value={transferTo}
                    onChange={e => setTransferTo(e.target.value)}
                    className="form-select"
                  >
                    {wallets.map(w => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Amount */}
              <div className="form-group">
                <label>SỐ TIỀN CHUYỂN</label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0đ"
                  value={transferAmount}
                  onChange={e => handleAmountChange(e.target.value, setTransferAmount)}
                  className="form-input"
                  required
                  autoFocus
                />
              </div>

              {/* Date */}
              <div className="form-group">
                <label>NGÀY GIAO DỊCH</label>
                <input
                  type="date"
                  value={transferDate}
                  onChange={e => setTransferDate(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              {/* Description */}
              <div className="form-group">
                <label>GHI CHÚ CHUYỂN KHOẢN</label>
                <input
                  type="text"
                  value={transferDesc}
                  onChange={e => setTransferDesc(e.target.value)}
                  className="form-input"
                />
              </div>

              <button
                type="submit"
                className="button-primary"
                style={{ width: '100%', padding: '14px', marginTop: '16px' }}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Đang thực hiện...' : 'Xác nhận chuyển ví'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Top Up Wallet Modal Overlay */}
      {showTopUpModal && selectedWalletForTopUp && (
        <div className="modal-overlay" onClick={() => { setShowTopUpModal(false); setSelectedWalletForTopUp(null); }}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2 style={{ fontSize: '18px', fontWeight: 700 }}>Nạp tiền: {selectedWalletForTopUp.name}</h2>
              <button className="modal-close" onClick={() => { setShowTopUpModal(false); setSelectedWalletForTopUp(null); }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleTopUpSubmit}>
              {/* Amount */}
              <div className="form-group">
                <label>SỐ TIỀN NẠP (VND)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0đ"
                  value={topUpAmount}
                  onChange={e => handleAmountChange(e.target.value, setTopUpAmount)}
                  className="form-input"
                  required
                  autoFocus
                />
              </div>

              {/* Description */}
              <div className="form-group">
                <label>GHI CHÚ / NỘI DUNG</label>
                <input
                  type="text"
                  value={topUpDesc}
                  onChange={e => setTopUpDesc(e.target.value)}
                  className="form-input"
                />
              </div>

              <button
                type="submit"
                className="button-primary"
                style={{ width: '100%', padding: '14px', marginTop: '16px' }}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Đang thực hiện...' : 'Xác nhận nạp tiền'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Edit Wallet Modal Overlay */}
      {showEditModal && editingWallet && (
        <div className="modal-overlay" onClick={() => { setShowEditModal(false); setEditingWallet(null); }}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2 style={{ fontSize: '18px', fontWeight: 700 }}>Sửa thông tin ví</h2>
              <button className="modal-close" onClick={() => { setShowEditModal(false); setEditingWallet(null); }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditWallet}>
              {/* Wallet Name */}
              <div className="form-group">
                <label>TÊN VÍ / NGÂN HÀNG</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Vietcombank, Momo..."
                  value={editWalletName}
                  onChange={e => setEditWalletName(e.target.value)}
                  className="form-input"
                  required
                  autoFocus
                />
              </div>

              {/* Wallet Type */}
              <div className="form-group">
                <label>LOẠI HÌNH TÀI KHOẢN</label>
                <select
                  value={editWalletType}
                  onChange={e => {
                    const val = e.target.value as 'bank' | 'e-wallet' | 'cash';
                    setEditWalletType(val);
                    if (val === 'bank') {
                      setEditWalletSubType('MBBank');
                      setEditWalletName('MBBank');
                    } else if (val === 'e-wallet') {
                      setEditWalletSubType('Momo');
                      setEditWalletName('Momo');
                    } else if (val === 'cash') {
                      setEditWalletSubType('Tiền mặt (Lớn)');
                      setEditWalletName('Tiền mặt (Lớn)');
                    }
                  }}
                  className="form-select"
                >
                  <option value="bank">🏦 Ngân hàng (Bank)</option>
                  <option value="e-wallet">📱 Ví điện tử (E-Wallet)</option>
                  <option value="cash">💵 Tiền mặt (Cash)</option>
                </select>
              </div>

              {/* Wallet Sub-Type */}
              <div className="form-group">
                <label>
                  {editWalletType === 'bank' ? 'CHI TIẾT NGÂN HÀNG' : editWalletType === 'e-wallet' ? 'CHI TIẾT VÍ ĐIỆN TỬ' : 'CHI TIẾT TIỀM MẶT'}
                </label>
                {editWalletType === 'bank' && (
                  <select
                    value={editWalletSubType}
                    onChange={e => {
                      setEditWalletSubType(e.target.value);
                      setEditWalletName(e.target.value);
                    }}
                    className="form-select"
                  >
                    <option value="MBBank">🏦 MBBank</option>
                    <option value="TPBank">🏦 TPBank</option>
                    <option value="Techcombank">🏦 Techcombank</option>
                  </select>
                )}
                {editWalletType === 'e-wallet' && (
                  <select
                    value={editWalletSubType}
                    onChange={e => {
                      setEditWalletSubType(e.target.value);
                      setEditWalletName(e.target.value);
                    }}
                    className="form-select"
                  >
                    <option value="Momo">📱 Momo</option>
                    <option value="VNPay">📱 VNPay</option>
                  </select>
                )}
                {editWalletType === 'cash' && (
                  <select
                    value={editWalletSubType}
                    onChange={e => {
                      setEditWalletSubType(e.target.value);
                      setEditWalletName(e.target.value);
                    }}
                    className="form-select"
                  >
                    <option value="Tiền mặt (Lớn)">💵 Tiền mặt (Lớn)</option>
                    <option value="Tiền lẻ (Nhỏ)">💵 Tiền lẻ (Nhỏ)</option>
                  </select>
                )}
              </div>

              {/* Wallet Balance */}
              <div className="form-group">
                <label>SỐ DƯ HIỆN TẠI (VND)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0đ"
                  value={editWalletBalance}
                  onChange={e => handleAmountChange(e.target.value, setEditWalletBalance)}
                  className="form-input"
                  required
                />
              </div>

              {/* Theme Color Picker */}
              <div className="form-group">
                <label>MÀU SẮC CHỦ ĐẠO THẺ</label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                  {COLORS.map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setEditWalletColor(c)}
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        background: c,
                        border: editWalletColor === c ? '3px solid var(--text-primary)' : 'none',
                        boxShadow: editWalletColor === c ? '0 0 10px rgba(0,0,0,0.5)' : 'none',
                        cursor: 'pointer',
                        transition: 'all 0.1s'
                      }}
                    ></button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="button-primary"
                style={{ width: '100%', padding: '14px', marginTop: '16px' }}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Đang cập nhật...' : 'Cập nhật ví'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Debt Modal Overlay */}
      {showAddDebtModal && (
        <div className="modal-overlay" onClick={() => setShowAddDebtModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2 style={{ fontSize: '18px', fontWeight: 700 }}>
                {newDebtType === 'borrow' ? 'Ghi nợ mới (Đi vay)' : 'Ghi nợ mới (Cho vay)'}
              </h2>
              <button className="modal-close" onClick={() => setShowAddDebtModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddDebtSubmit}>
              {/* Borrower Name */}
              <div className="form-group">
                <label>{newDebtType === 'borrow' ? 'TÊN CHỦ NỢ' : 'TÊN NGƯỜI VAY'}</label>
                <input
                  type="text"
                  placeholder={newDebtType === 'borrow' ? "Ví dụ: Nguyễn Văn A..." : "Ví dụ: Nguyễn Văn A..."}
                  value={debtBorrower}
                  onChange={e => setDebtBorrower(e.target.value)}
                  className="form-input"
                  required
                  autoFocus
                />
              </div>

              {/* Amount */}
              <div className="form-group">
                <label>{newDebtType === 'borrow' ? 'SỐ TIỀN VAY (VND)' : 'SỐ TIỀN CHO VAY (VND)'}</label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0đ"
                  value={debtAmount}
                  onChange={e => handleAmountChange(e.target.value, setDebtAmount)}
                  className="form-input"
                  required
                />
              </div>

              {/* Source Wallet */}
              <div className="form-group">
                <label>{newDebtType === 'borrow' ? 'VÍ NHẬN TIỀN' : 'NGUỒN TIỀN XUẤT PHÁT'}</label>
                <select
                  value={debtWalletId}
                  onChange={e => setDebtWalletId(e.target.value)}
                  className="form-select"
                  required
                >
                  <option value="none">
                    {newDebtType === 'borrow' ? '❌ Không chọn ví (đã vay từ trước)' : '❌ Không chọn nguồn (đã cho vay từ trước)'}
                  </option>
                  {wallets.map(w => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({formatCurrency(w.balance)})
                    </option>
                  ))}
                </select>
              </div>

              {/* Date */}
              <div className="form-group">
                <label>NGÀY GHI NỢ</label>
                <input
                  type="date"
                  value={debtDate}
                  onChange={e => setDebtDate(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              {/* Description */}
              <div className="form-group">
                <label>GHI CHÚ / MÔ TẢ</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Vay tiêu dùng, mua sắm..."
                  value={debtDesc}
                  onChange={e => setDebtDesc(e.target.value)}
                  className="form-input"
                />
              </div>

              <button
                type="submit"
                className="button-primary"
                style={{
                  width: '100%',
                  padding: '14px',
                  marginTop: '16px',
                  background: newDebtType === 'borrow' ? '#ef4444' : 'var(--primary-fill)',
                  color: newDebtType === 'borrow' ? '#fff' : 'var(--on-primary)',
                  boxShadow: newDebtType === 'borrow' ? '0 4px 12px rgba(239, 68, 68, 0.2)' : '0 4px 12px var(--primary-glow)'
                }}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Đang lưu...' : (newDebtType === 'borrow' ? 'Ghi nợ (Đi vay)' : 'Ghi nợ (Cho vay)')}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Repay Debt Modal Overlay */}
      {showRepayModal && repayTarget && (
        <div className="modal-overlay" onClick={() => { setShowRepayModal(false); setRepayTarget(null); }}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2 style={{ fontSize: '18px', fontWeight: 700 }}>
                {repayTarget.type === 'borrow' ? `Trả nợ cho: ${repayTarget.name}` : `Thu hồi nợ: ${repayTarget.name}`}
              </h2>
              <button className="modal-close" onClick={() => { setShowRepayModal(false); setRepayTarget(null); }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRepayDebtSubmit}>
              {/* Khoản nợ/vay gốc hiển thị lớn ở trên */}
              <div style={{
                textAlign: 'center',
                margin: '12px 0 20px 0',
                padding: '16px',
                background: 'rgb(var(--overlay) / 0.03)',
                borderRadius: '12px',
                border: '1px dashed rgb(var(--overlay) / 0.08)'
              }}>
                <div style={{
                  fontSize: '11px',
                  color: 'var(--text-secondary)',
                  fontWeight: 600,
                  letterSpacing: '0.05em',
                  marginBottom: '6px',
                  textTransform: 'uppercase'
                }}>
                  {repayTarget.type === 'borrow' ? 'Số tiền còn phải trả' : 'Số tiền chưa thu'}
                  {repayTarget.debts.length > 1 && ` (${repayTarget.debts.length} khoản)`}
                </div>
                <div style={{
                  fontSize: '24px',
                  fontWeight: 800,
                  color: repayTarget.type === 'borrow' ? 'var(--danger)' : 'var(--warning)'
                }}>
                  {formatCurrency(repayTarget.amount)}
                </div>
              </div>

              {/* Repay Amount */}
              <div className="form-group">
                <label>{repayTarget.type === 'borrow' ? 'SỐ TIỀN TRẢ NỢ (VND)' : 'SỐ TIỀN THU HỒI (VND)'}</label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0đ"
                  value={repayAmount}
                  onChange={e => handleAmountChange(e.target.value, setRepayAmount)}
                  className="form-input"
                  required
                  autoFocus
                />
              </div>

              {/* Destination Wallet */}
              <div className="form-group">
                <label>{repayTarget.type === 'borrow' ? 'VÍ XUẤT TIỀN ĐỂ TRẢ' : 'VÍ / TÀI KHOẢN NHẬN TIỀN'}</label>
                <select
                  value={repayWalletId}
                  onChange={e => setRepayWalletId(e.target.value)}
                  className="form-select"
                  required
                >
                  {wallets.map(w => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({formatCurrency(w.balance)})
                    </option>
                  ))}
                </select>
              </div>

              {/* How a lump sum is spread over the debts */}
              {repayTarget.debts.length > 1 && (
                <div style={{
                  background: 'rgb(var(--overlay) / 0.03)',
                  border: '1px solid var(--card-border)',
                  borderRadius: '12px',
                  padding: '12px 14px',
                  fontSize: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}>
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Trừ vào khoản cũ nhất trước</span>
                  {(() => {
                    const shares = allocateRepayment(repayTarget.debts, parseInt(repayAmount.replace(/[^0-9]/g, '')) || 0);
                    return repayTarget.debts.map(d => {
                      const share = shares.find(s => s.debt.id === d.id);
                      return (
                        <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                          <span style={{ minWidth: 0, wordBreak: 'break-word' }}>
                            {d.date}{d.description && ` • ${d.description}`}
                          </span>
                          <span style={{ flexShrink: 0, fontWeight: 600, color: share ? 'var(--income-color)' : 'var(--text-secondary)' }}>
                            {!share
                              ? `Còn ${formatCurrency(d.amount)}`
                              : share.remaining === 0
                                ? `Trả hết ${formatCurrency(share.paid)}`
                                : `Trả ${formatCurrency(share.paid)}, còn ${formatCurrency(share.remaining)}`}
                          </span>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}

              <button
                type="submit"
                className="button-primary"
                style={{
                  width: '100%',
                  padding: '14px',
                  marginTop: '16px',
                  background: repayTarget.type === 'borrow' ? '#ef4444' : 'var(--primary-fill)',
                  color: repayTarget.type === 'borrow' ? '#fff' : 'var(--on-primary)',
                  boxShadow: repayTarget.type === 'borrow' ? '0 4px 12px rgba(239, 68, 68, 0.2)' : '0 4px 12px var(--primary-glow)'
                }}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Đang thực hiện...' : (repayTarget.type === 'borrow' ? 'Trả nợ' : 'Thu hồi')}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Debt History Modal Overlay */}
      {showHistoryModal && historyDebtItem && (
        <div className="modal-overlay" onClick={() => { setShowHistoryModal(false); setHistoryDebtItem(null); }}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '390px' }}>
            <div className="modal-header">
              <h2 style={{ fontSize: '18px', fontWeight: 700 }}>
                Lịch sử: {historyDebtItem.type === 'borrow' ? `Nợ ${historyDebtItem.borrower}` : `Cho ${historyDebtItem.borrower} vay`}
              </h2>
              <button className="modal-close" onClick={() => { setShowHistoryModal(false); setHistoryDebtItem(null); }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginTop: '12px' }}>
              {/* Debt Summary */}
              <div style={{
                background: 'rgb(var(--overlay) / 0.04)',
                border: '1px solid rgb(var(--overlay) / 0.12)',
                borderRadius: '16px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                boxShadow: '0 4px 20px rgba(0, 0, 0, 0.2)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Ngày tạo:</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{historyDebtItem.date}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Nội dung:</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)', textAlign: 'right' }}>{historyDebtItem.description || 'Không có ghi chú'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Ví liên kết gốc:</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                    {(() => {
                      const w = wallets.find(wallet => wallet.id === historyDebtItem.walletId);
                      return w ? w.name : 'Không qua ví';
                    })()}
                  </span>
                </div>
                
                <div style={{ borderTop: '1px solid rgb(var(--overlay) / 0.08)', margin: '6px 0' }}></div>
                
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Số tiền gốc ban đầu:</span>
                  <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '14px' }}>
                    {formatCurrency(historyDebtItem.originalAmount ?? historyDebtItem.amount)}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Đã trả / thu hồi:</span>
                  <span style={{ fontWeight: 700, color: 'var(--income-color)', fontSize: '14px' }}>
                    {formatCurrency((historyDebtItem.originalAmount ?? historyDebtItem.amount) - historyDebtItem.amount)}
                  </span>
                </div>
                
                <div style={{ borderTop: '1px dashed rgb(var(--overlay) / 0.12)', margin: '6px 0' }}></div>
                
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>Số tiền còn lại:</span>
                  <span style={{ fontWeight: 800, color: historyDebtItem.type === 'borrow' ? 'var(--danger)' : 'var(--warning)', fontSize: '17px' }}>
                    {formatCurrency(historyDebtItem.amount)}
                  </span>
                </div>
              </div>

              {/* Repayments History List */}
              <div>
                <h3 style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '14px', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                  Lịch sử thanh toán chi tiết ({historyDebtItem.repayments?.length || 0})
                </h3>
                
                {!historyDebtItem.repayments || historyDebtItem.repayments.length === 0 ? (
                  <div style={{
                    textAlign: 'center',
                    padding: '24px',
                    color: 'var(--text-secondary)',
                    background: 'rgb(var(--overlay) / 0.01)',
                    border: '1px dashed var(--card-border)',
                    borderRadius: '12px',
                    fontSize: '13px'
                  }}>
                    Chưa có lượt trả nợ nào được ghi nhận.
                  </div>
                ) : (
                  <div style={{
                    position: 'relative',
                    borderLeft: '2px solid rgb(var(--overlay) / 0.08)',
                    marginLeft: '12px',
                    paddingLeft: '20px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '16px',
                    maxHeight: '220px',
                    overflowY: 'auto',
                    paddingRight: '8px',
                    paddingTop: '4px',
                    paddingBottom: '4px'
                  }}>
                    {historyDebtItem.repayments.map((rep: any, idx: number) => {
                      const repWallet = wallets.find(wallet => wallet.id === rep.walletId);
                      return (
                        <div key={rep.id || idx} style={{ position: 'relative' }}>
                          {/* Dot on the timeline */}
                          <div style={{
                            position: 'absolute',
                            left: '-27px',
                            top: '4px',
                            width: '12px',
                            height: '12px',
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                            border: '3px solid var(--card-bg)',
                            boxShadow: '0 0 0 2px rgba(16, 185, 129, 0.2)'
                          }} />
                          
                          {/* Content */}
                          <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start'
                          }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                                Đợt #{idx + 1} • {rep.date}
                              </span>
                              <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                                Qua ví: <strong style={{ color: repWallet?.color || 'var(--text-secondary)' }}>{repWallet ? repWallet.name : 'Không qua ví'}</strong>
                              </span>
                            </div>
                            <span style={{ fontSize: '14px', fontWeight: 800, color: 'var(--income-color)' }}>
                              +{formatCurrency(rep.amount)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Asset Modal Overlay */}
      {showAddAssetModal && (
        <div className="modal-overlay" onClick={() => setShowAddAssetModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2 style={{ fontSize: '18px', fontWeight: 700 }}>Thêm tài sản mới</h2>
              <button className="modal-close" onClick={() => setShowAddAssetModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddAssetSubmit}>
              {/* Asset Name */}
              <div className="form-group">
                <label>TÊN TÀI SẢN</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Vàng 9999 SJC, Cổ phiếu FPT..."
                  value={newAssetName}
                  onChange={e => setNewAssetName(e.target.value)}
                  className="form-input"
                  required
                  autoFocus
                />
              </div>

              {/* Unit */}
              <div className="form-group">
                <label>ĐƠN VỊ TÍNH</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Chỉ, Lượng, Cổ phiếu..."
                  value={newAssetUnit}
                  onChange={e => setNewAssetUnit(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              {/* Quantity */}
              <div className="form-group">
                <label>SỐ LƯỢNG</label>
                <input
                  type="text"
                  placeholder="0.0"
                  value={newAssetQuantity}
                  onChange={e => {
                    const val = e.target.value.replace(/[^0-9.]/g, '');
                    setNewAssetQuantity(val);
                  }}
                  className="form-input"
                  required
                />
              </div>

              {/* Purchase Price per unit */}
              <div className="form-group">
                <label>ĐƠN GIÁ LÚC MUA (VND)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0đ"
                  value={newAssetPurchasePricePerUnit}
                  onChange={e => handleAmountChange(e.target.value, setNewAssetPurchasePricePerUnit)}
                  className="form-input"
                  required
                />
              </div>

              {/* Price per unit */}
              <div className="form-group">
                <label>ĐƠN GIÁ HIỆN TẠI (VND)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0đ"
                  value={newAssetPricePerUnit}
                  onChange={e => handleAmountChange(e.target.value, setNewAssetPricePerUnit)}
                  className="form-input"
                  required
                />
              </div>

              {/* Date */}
              <div className="form-group">
                <label>NGÀY SỞ HỮU</label>
                <input
                  type="date"
                  value={newAssetDate}
                  onChange={e => setNewAssetDate(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              {/* Description */}
              <div className="form-group">
                <label>GHI CHÚ / MÔ TẢ</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Mua ở tiệm PNJ..."
                  value={newAssetDesc}
                  onChange={e => setNewAssetDesc(e.target.value)}
                  className="form-input"
                />
              </div>

              {/* Theme Color Picker */}
              <div className="form-group">
                <label>MÀU SẮC THẺ TÀI SẢN</label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                  {COLORS.map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewAssetColor(c)}
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        background: c,
                        border: newAssetColor === c ? '3px solid var(--text-primary)' : 'none',
                        boxShadow: newAssetColor === c ? '0 0 10px rgba(0,0,0,0.5)' : 'none',
                        cursor: 'pointer',
                        transition: 'all 0.1s'
                      }}
                    ></button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="button-primary"
                style={{ width: '100%', padding: '14px', marginTop: '16px' }}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Đang lưu...' : 'Thêm tài sản'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Edit Asset Modal Overlay */}
      {showEditAssetModal && editingAsset && (
        <div className="modal-overlay" onClick={() => { setShowEditAssetModal(false); setEditingAsset(null); }}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2 style={{ fontSize: '18px', fontWeight: 700 }}>Sửa tài sản</h2>
              <button className="modal-close" onClick={() => { setShowEditAssetModal(false); setEditingAsset(null); }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditAssetSubmit}>
              {/* Asset Name */}
              <div className="form-group">
                <label>TÊN TÀI SẢN</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Vàng 9999 SJC..."
                  value={editAssetName}
                  onChange={e => setEditAssetName(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              {/* Unit */}
              <div className="form-group">
                <label>ĐƠN VỊ TÍNH</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Chỉ, Lượng..."
                  value={editAssetUnit}
                  onChange={e => setEditAssetUnit(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              {/* Quantity */}
              <div className="form-group">
                <label>SỐ LƯỢNG</label>
                <input
                  type="text"
                  placeholder="0.0"
                  value={editAssetQuantity}
                  onChange={e => {
                    const val = e.target.value.replace(/[^0-9.]/g, '');
                    setEditAssetQuantity(val);
                  }}
                  className="form-input"
                  required
                />
              </div>

              {/* Purchase Price per unit */}
              <div className="form-group">
                <label>ĐƠN GIÁ LÚC MUA (VND)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0đ"
                  value={editAssetPurchasePricePerUnit}
                  onChange={e => handleAmountChange(e.target.value, setEditAssetPurchasePricePerUnit)}
                  className="form-input"
                  required
                />
              </div>

              {/* Price per unit */}
              <div className="form-group">
                <label>ĐƠN GIÁ HIỆN TẠI (VND)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0đ"
                  value={editAssetPricePerUnit}
                  onChange={e => handleAmountChange(e.target.value, setEditAssetPricePerUnit)}
                  className="form-input"
                  required
                />
              </div>

              {/* Date */}
              <div className="form-group">
                <label>NGÀY SỞ HỮU</label>
                <input
                  type="date"
                  value={editAssetDate}
                  onChange={e => setEditAssetDate(e.target.value)}
                  className="form-input"
                  required
                />
              </div>

              {/* Description */}
              <div className="form-group">
                <label>GHI CHÚ / MÔ TẢ</label>
                <input
                  type="text"
                  placeholder="Ví dụ: Mua ở tiệm..."
                  value={editAssetDesc}
                  onChange={e => setEditAssetDesc(e.target.value)}
                  className="form-input"
                />
              </div>

              {/* Theme Color Picker */}
              <div className="form-group">
                <label>MÀU SẮC THẺ TÀI SẢN</label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                  {COLORS.map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setEditAssetColor(c)}
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        background: c,
                        border: editAssetColor === c ? '3px solid var(--text-primary)' : 'none',
                        boxShadow: editAssetColor === c ? '0 0 10px rgba(0,0,0,0.5)' : 'none',
                        cursor: 'pointer',
                        transition: 'all 0.1s'
                      }}
                    ></button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="button-primary"
                style={{ width: '100%', padding: '14px', marginTop: '16px' }}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Đang cập nhật...' : 'Cập nhật tài sản'}
              </button>
            </form>
          </div>
        </div>
      )}

      <style>{`
        .card-delete:hover {
          background: rgba(255, 63, 94, 0.4) !important;
        }
      `}</style>

    </div>
  );
};
