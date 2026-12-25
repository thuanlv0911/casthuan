import React, { useState } from 'react';
import { Coins, Pencil, PiggyBank, PlusCircle, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Saving, Wallet } from '../services/api';
import { formatCurrency } from '../utils/format';
import { getDaysLeft, getExpectedPayout, getInterest, getMaturityDate, getToday, isMatured } from '../utils/savings';
import { FormMessage } from './FormMessage';

const TERMS = [0, 1, 2, 3, 6, 9, 12, 13, 18, 24, 36];

const formatTerm = (months: number) => months === 0 ? 'Không kỳ hạn' : `${months} tháng`;
const formatDay = (day: string) => day.split('-').reverse().join('/');
const formatRate = (rate: number) => rate.toLocaleString('vi-VN');
const formatAmountInput = (amount: number) => amount.toLocaleString('vi-VN');
const readAmount = (text: string) => Number(text.replace(/\D/g, ''));

const getWalletName = (wallets: Wallet[], id?: string) =>
  id === 'none' ? 'Không trừ ví' : wallets.find(w => w.id === id)?.name ?? 'Ví đã xóa';

const getErrorText = (err: unknown) => err instanceof Error ? err.message : 'Có lỗi xảy ra, vui lòng thử lại.';

const WalletOptions: React.FC<{ wallets: Wallet[] }> = ({ wallets }) => wallets.map(w => (
  <option key={w.id} value={w.id}>{w.name} ({formatCurrency(w.balance)})</option>
));

interface ModalProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

const Modal: React.FC<ModalProps> = ({ title, onClose, children }) => (
  <div className="modal-overlay" onClick={onClose}>
    <div className="modal-content" onClick={e => e.stopPropagation()}>
      <div className="modal-header">
        <h2 style={{ fontSize: '18px', wordBreak: 'break-word' }}>{title}</h2>
        <button className="modal-close" onClick={onClose} aria-label="Đóng">
          <X size={18} />
        </button>
      </div>
      {children}
    </div>
  </div>
);

// Adds a saving, or edits `saving` when given
const SavingForm: React.FC<{ saving?: Saving; onClose: () => void }> = ({ saving, onClose }) => {
  const { wallets, addSaving, updateSaving } = useApp();
  const [name, setName] = useState<string>(saving?.name ?? '');
  const [principal, setPrincipal] = useState<string>(saving ? formatAmountInput(saving.principal) : '');
  const [rate, setRate] = useState<string>(saving ? formatRate(saving.annualRate) : '');
  const [termMonths, setTermMonths] = useState<number>(saving?.termMonths ?? 6);
  const [startDate, setStartDate] = useState<string>(saving?.startDate ?? getToday());
  const [walletId, setWalletId] = useState<string>(saving?.walletId ?? '');
  const [description, setDescription] = useState<string>(saving?.description ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  // The wallet was charged this amount, so changing it here would put the two out of step
  const isCharged = saving !== undefined && saving.walletId !== 'none';

  const amount = readAmount(principal);
  const annualRate = /^\d{1,2}([.,]\d+)?$/.test(rate.trim()) ? Number(rate.trim().replace(',', '.')) : NaN;
  const terms = { principal: amount, annualRate, termMonths, startDate };
  const maturity = startDate ? getMaturityDate(terms) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErrorMsg('Vui lòng nhập tên ngân hàng.');
    if (amount <= 0) return setErrorMsg('Vui lòng nhập số tiền gửi.');
    if (Number.isNaN(annualRate)) return setErrorMsg('Lãi suất không hợp lệ. Ví dụ: 5,5');

    const data = { ...terms, walletId, name: name.trim(), description: description.trim() };
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      if (saving) await updateSaving(saving.id, data);
      else await addSaving(data);
      onClose();
    } catch (err) {
      setErrorMsg(getErrorText(err));
      setIsSubmitting(false);
    }
  };

  return (
    <Modal title={saving ? 'Sửa khoản tiết kiệm' : 'Thêm khoản tiết kiệm'} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="saving-name">NGÂN HÀNG / TÊN SỔ</label>
          <input id="saving-name" type="text" className="form-input" placeholder="Ví dụ: Vietcombank" value={name} onChange={e => setName(e.target.value)} required />
        </div>
        <div className="form-group">
          <label htmlFor="saving-principal">SỐ TIỀN GỬI (VND)</label>
          <input
            id="saving-principal"
            type="text"
            inputMode="numeric"
            className="form-input"
            placeholder="0"
            value={principal}
            onChange={e => setPrincipal(readAmount(e.target.value) ? formatAmountInput(readAmount(e.target.value)) : '')}
            disabled={isCharged}
            required
          />
        </div>
        <div className="form-group">
          <label htmlFor="saving-wallet">RÚT TIỀN TỪ VÍ NÀO</label>
          <select id="saving-wallet" className="form-select" value={walletId} onChange={e => setWalletId(e.target.value)} disabled={isCharged} required>
            <option value="" disabled>Chọn ví</option>
            <WalletOptions wallets={wallets} />
            <option value="none">Không trừ ví (đã gửi từ trước)</option>
            {isCharged && !wallets.some(w => w.id === walletId) && <option value={walletId}>{getWalletName(wallets, walletId)}</option>}
          </select>
          {isCharged && (
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Tiền đã trừ vào ví nên không đổi được số tiền và ví.</span>
          )}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div className="form-group">
            <label htmlFor="saving-rate">LÃI SUẤT (%/NĂM)</label>
            <input id="saving-rate" type="text" inputMode="decimal" className="form-input" style={{ width: '100%' }} placeholder="5,5" value={rate} onChange={e => setRate(e.target.value)} required />
          </div>
          <div className="form-group">
            <label htmlFor="saving-term">KỲ HẠN</label>
            <select id="saving-term" className="form-select" value={termMonths} onChange={e => setTermMonths(Number(e.target.value))}>
              {TERMS.map(months => <option key={months} value={months}>{formatTerm(months)}</option>)}
            </select>
          </div>
        </div>
        <div className="form-group">
          <label htmlFor="saving-start">NGÀY GỬI</label>
          <input id="saving-start" type="date" className="form-input" value={startDate} onChange={e => setStartDate(e.target.value)} required />
        </div>
        <div className="form-group">
          <label htmlFor="saving-note">GHI CHÚ</label>
          <input id="saving-note" type="text" className="form-input" value={description} onChange={e => setDescription(e.target.value)} />
        </div>

        {maturity && amount > 0 && !Number.isNaN(annualRate) && (
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '16px' }}>
            Đáo hạn ngày {formatDay(maturity)}, dự kiến lãi{' '}
            <strong style={{ color: 'var(--income-color)' }}>{formatCurrency(getInterest(terms, maturity))}</strong>.
          </p>
        )}
        {errorMsg && <FormMessage type="error">{errorMsg}</FormMessage>}
        <button type="submit" className="button-primary" style={{ width: '100%' }} disabled={isSubmitting}>
          {isSubmitting ? 'Đang lưu...' : saving ? 'Lưu thay đổi' : 'Thêm khoản tiết kiệm'}
        </button>
      </form>
    </Modal>
  );
};

const CloseSavingForm: React.FC<{ saving: Saving; onClose: () => void }> = ({ saving, onClose }) => {
  const { wallets, closeSaving } = useApp();
  const today = getToday();
  const [date, setDate] = useState<string>(today);
  const [typedAmount, setTypedAmount] = useState<string | null>(null);
  const [walletId, setWalletId] = useState<string>(wallets.find(w => w.id === saving.walletId)?.id ?? wallets[0]?.id ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Follows the closing date until the user types what the bank really paid
  const received = typedAmount ?? formatAmountInput(getExpectedPayout(saving, date || today));
  const isEarly = saving.termMonths > 0 && !isMatured(saving, date || today);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readAmount(received) <= 0) return setErrorMsg('Vui lòng nhập số tiền nhận về.');
    if (date < saving.startDate) return setErrorMsg('Ngày tất toán phải từ ngày gửi trở đi.');
    if (!walletId) return setErrorMsg('Vui lòng tạo một ví để nhận tiền trước.');

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await closeSaving(saving.id, readAmount(received), walletId, date);
      onClose();
    } catch (err) {
      setErrorMsg(getErrorText(err));
      setIsSubmitting(false);
    }
  };

  return (
    <Modal title={`Tất toán: ${saving.name}`} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '16px' }}>
          Tiền gốc {formatCurrency(saving.principal)}.{' '}
          {isEarly && 'Khoản này chưa đáo hạn, rút sớm thường gần như không có lãi. Hãy sửa số tiền theo ngân hàng trả.'}
        </p>
        <div className="form-group">
          <label htmlFor="closing-date">NGÀY TẤT TOÁN</label>
          <input id="closing-date" type="date" className="form-input" value={date} min={saving.startDate} onChange={e => setDate(e.target.value)} required />
        </div>
        <div className="form-group">
          <label htmlFor="closing-amount">TỔNG TIỀN NHẬN VỀ, CẢ GỐC VÀ LÃI (VND)</label>
          <input
            id="closing-amount"
            type="text"
            inputMode="numeric"
            className="form-input"
            value={received}
            onChange={e => setTypedAmount(readAmount(e.target.value) ? formatAmountInput(readAmount(e.target.value)) : '')}
            required
          />
        </div>
        <div className="form-group">
          <label htmlFor="closing-wallet">VÍ NHẬN TIỀN</label>
          <select id="closing-wallet" className="form-select" value={walletId} onChange={e => setWalletId(e.target.value)} required>
            <WalletOptions wallets={wallets} />
          </select>
        </div>
        {errorMsg && <FormMessage type="error">{errorMsg}</FormMessage>}
        <button type="submit" className="button-primary" style={{ width: '100%' }} disabled={isSubmitting}>
          {isSubmitting ? 'Đang lưu...' : 'Tất toán'}
        </button>
      </form>
    </Modal>
  );
};

const card: React.CSSProperties = {
  background: 'var(--card-bg)',
  border: '1px solid var(--card-border)',
  borderRadius: '16px',
  padding: '16px'
};

const iconButton: React.CSSProperties = {
  background: 'rgb(var(--overlay) / 0.05)',
  border: 'none',
  color: 'var(--text-secondary)',
  width: '36px',
  height: '36px',
  borderRadius: '50%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer'
};

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '13px' }}>
    <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
    <span style={{ fontWeight: 600, textAlign: 'right' }}>{children}</span>
  </div>
);

export const SavingsPanel: React.FC = () => {
  const { savings, wallets, deleteSaving } = useApp();
  const [editing, setEditing] = useState<Saving | 'new' | null>(null);
  const [closing, setClosing] = useState<Saving | null>(null);
  const [showClosed, setShowClosed] = useState<boolean>(false);

  const today = getToday();
  // Nearest maturity first, savings without a term last
  const active = savings.filter(s => s.status === 'active')
    .sort((a, b) => (getMaturityDate(a) ?? '9999').localeCompare(getMaturityDate(b) ?? '9999'));
  const closed = savings.filter(s => s.status === 'closed')
    .sort((a, b) => (b.closedDate ?? '').localeCompare(a.closedDate ?? ''));
  const totalPrincipal = active.reduce((sum, s) => sum + s.principal, 0);
  const totalInterest = active.reduce((sum, s) => sum + getInterest(s, today), 0);

  const handleDelete = (s: Saving) => {
    if (window.confirm(`Xóa khoản tiết kiệm "${s.name}"? Số dư ví và lịch sử giao dịch sẽ không thay đổi.`)) {
      deleteSaving(s.id).catch(err => alert(getErrorText(err)));
    }
  };

  const renderSaving = (s: Saving) => {
    const maturity = getMaturityDate(s);
    const matured = isMatured(s, today);
    const isClosed = s.status === 'closed';
    return (
      <div key={s.id} style={{ ...card, display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'var(--primary-glow)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <PiggyBank size={20} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '15px', fontWeight: 700, wordBreak: 'break-word' }}>{s.name}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{formatTerm(s.termMonths)}, {formatRate(s.annualRate)}%/năm</div>
          </div>
          <span style={{ fontSize: '17px', fontWeight: 800, flexShrink: 0 }}>{formatCurrency(s.principal)}</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <Row label="Rút từ ví">{getWalletName(wallets, s.walletId)}</Row>
          <Row label="Ngày gửi">{formatDay(s.startDate)}</Row>
          {isClosed ? (
            <>
              <Row label="Ngày tất toán">{formatDay(s.closedDate ?? '')}</Row>
              <Row label="Đã nhận về">{formatCurrency(s.receivedAmount ?? 0)}</Row>
              <Row label="Tiền về ví">{getWalletName(wallets, s.closedWalletId)}</Row>
            </>
          ) : (
            <>
              {maturity && (
                <Row label="Đáo hạn">
                  {formatDay(maturity)}{' '}
                  <span style={{ color: matured ? 'var(--warning)' : 'var(--text-secondary)' }}>
                    ({matured ? 'đã đáo hạn' : `còn ${getDaysLeft(s, today)} ngày`})
                  </span>
                </Row>
              )}
              <Row label="Lãi tạm tính đến nay"><span style={{ color: 'var(--income-color)' }}>+{formatCurrency(getInterest(s, today))}</span></Row>
              {maturity && <Row label="Nhận về khi đáo hạn">{formatCurrency(getExpectedPayout(s, maturity))}</Row>}
            </>
          )}
          {s.description && <Row label="Ghi chú">{s.description}</Row>}
        </div>

        <div className="write-action" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid rgb(var(--overlay) / 0.05)', paddingTop: '12px' }}>
          {!isClosed && (
            <>
              <button
                type="button"
                onClick={() => setClosing(s)}
                style={{ background: 'var(--income-bg)', color: 'var(--income-color)', border: 'none', borderRadius: '18px', padding: '0 14px', fontSize: '13px', fontWeight: 600, fontFamily: 'var(--font-sans)', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
              >
                <Coins size={14} /> Tất toán
              </button>
              <button type="button" style={iconButton} onClick={() => setEditing(s)} aria-label={`Sửa ${s.name}`}><Pencil size={14} /></button>
            </>
          )}
          <button type="button" style={{ ...iconButton, color: 'var(--danger)' }} onClick={() => handleDelete(s)} aria-label={`Xóa ${s.name}`}><Trash2 size={14} /></button>
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: 600 }}>TỔNG TIỀN ĐANG GỬI</span>
          <span style={{ fontSize: '20px', fontWeight: 800 }}>{formatCurrency(totalPrincipal)}</span>
        </div>
        <Row label="Lãi tạm tính đến nay"><span style={{ color: 'var(--income-color)' }}>+{formatCurrency(totalInterest)}</span></Row>
      </div>

      <button type="button" className="button-primary write-action" style={{ padding: '12px', borderRadius: '12px', fontSize: '13px' }} onClick={() => setEditing('new')}>
        <PlusCircle size={15} /> Thêm khoản tiết kiệm
      </button>

      {active.length === 0 && (
        <div style={{ ...card, padding: '40px 20px', textAlign: 'center', color: 'var(--text-secondary)' }}>
          Chưa có khoản tiết kiệm nào đang gửi.
        </div>
      )}
      {active.map(renderSaving)}

      {closed.length > 0 && (
        <button
          type="button"
          aria-expanded={showClosed}
          onClick={() => setShowClosed(!showClosed)}
          style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', padding: '12px', fontSize: '13px', fontWeight: 600, fontFamily: 'var(--font-sans)', cursor: 'pointer' }}
        >
          {showClosed ? 'Ẩn' : 'Xem'} khoản đã tất toán ({closed.length})
        </button>
      )}
      {showClosed && closed.map(renderSaving)}

      {editing && <SavingForm saving={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {closing && <CloseSavingForm saving={closing} onClose={() => setClosing(null)} />}
    </div>
  );
};
