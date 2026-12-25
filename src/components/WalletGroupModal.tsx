import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { WalletGroup } from '../utils/walletGroups';
import { getGroupName, getWalletIcon, groupWallets } from '../utils/walletGroups';
import { formatCurrency } from '../utils/format';
import { FormMessage } from './FormMessage';

interface WalletGroupModalProps {
  group?: WalletGroup; // the group to change; a new one is made without it
  onClose: () => void;
}

export const WalletGroupModal: React.FC<WalletGroupModalProps> = ({ group, onClose }) => {
  const { wallets, owner, setWalletGroups } = useApp();
  const [name, setName] = useState<string>(group?.name ?? '');
  const [selectedIds, setSelectedIds] = useState<string[]>(group?.wallets.map(w => w.id) ?? []);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const selectedTotal = wallets.filter(w => selectedIds.includes(w.id)).reduce((sum, w) => sum + w.balance, 0);

  const toggle = (id: string) =>
    setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);

  const save = async (groupName: string, walletIds: string[]) => {
    const removed = (group?.wallets ?? []).filter(w => !walletIds.includes(w.id));
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await setWalletGroups([
        ...walletIds.map(id => ({ id, group: groupName })),
        ...removed.map(w => ({ id: w.id, group: '' }))
      ]);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu nhóm ví.');
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const typed = name.trim();
    if (!typed) return setErrorMsg('Vui lòng nhập tên nhóm.');
    if (selectedIds.length === 0) return setErrorMsg('Vui lòng chọn ít nhất 1 ví.');
    // "tpbank" joins an existing "TPBank" instead of making a second group
    const existing = groupWallets(wallets, owner.role)
      .find(g => g.name !== group?.name && g.name.toLowerCase() === typed.toLowerCase());
    save(existing?.name ?? typed, selectedIds);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2 style={{ fontSize: '18px', fontWeight: 700 }}>{group ? 'Sửa nhóm ví' : 'Gom nhóm ví'}</h2>
          <button className="modal-close" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="wallet-group-name">TÊN NHÓM</label>
            <input
              id="wallet-group-name"
              type="text"
              className="form-input"
              placeholder="Ví dụ: Tiền tiêu hằng ngày"
              maxLength={40}
              value={name}
              onChange={e => setName(e.target.value)}
              required
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
            {wallets.map(w => {
              const isSelected = selectedIds.includes(w.id);
              const currentGroup = getGroupName(w, owner.role);
              return (
                <label
                  key={w.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '12px 14px',
                    borderRadius: '12px',
                    border: `1px solid ${isSelected ? 'var(--primary)' : 'var(--card-border)'}`,
                    background: isSelected ? 'var(--primary-glow)' : 'rgb(var(--overlay) / 0.03)',
                    cursor: 'pointer'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggle(w.id)}
                    style={{ width: '18px', height: '18px', accentColor: 'var(--primary)', flexShrink: 0 }}
                  />
                  <span style={{ flex: 1, minWidth: 0, fontSize: '14px', fontWeight: 600, wordBreak: 'break-word' }}>
                    {getWalletIcon(w.type)} {w.name}
                    {currentGroup && currentGroup !== group?.name && (
                      <span style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)' }}>
                        Đang ở nhóm {currentGroup}
                      </span>
                    )}
                  </span>
                  <span style={{ fontSize: '14px', fontWeight: 700, flexShrink: 0 }}>{formatCurrency(w.balance)}</span>
                </label>
              );
            })}
          </div>

          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
            Tổng nhóm: <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(selectedTotal)}</strong>
          </p>
          {errorMsg && <FormMessage type="error">{errorMsg}</FormMessage>}
          <button type="submit" className="button-primary" style={{ width: '100%' }} disabled={isSubmitting}>
            {isSubmitting ? 'Đang lưu...' : 'Lưu nhóm'}
          </button>
          {group && (
            <button
              type="button"
              className="button-secondary"
              style={{ width: '100%', marginTop: '8px', color: 'var(--danger)' }}
              onClick={() => save('', [])}
              disabled={isSubmitting}
            >
              Bỏ nhóm này
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
