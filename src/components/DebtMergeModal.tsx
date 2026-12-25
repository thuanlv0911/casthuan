import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { DebtGroup } from '../utils/debts';
import { formatCurrency } from '../utils/format';

interface DebtMergeModalProps {
  groups: DebtGroup[];
  onClose: () => void;
  onMerge: (debtIds: string[], groupName: string) => Promise<void>;
}

export const DebtMergeModal: React.FC<DebtMergeModalProps> = ({ groups, onClose, onMerge }) => {
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [customName, setCustomName] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selected = groups.filter(g => selectedKeys.includes(g.key));
  // Until the user types a name, use the first person they ticked
  const groupName = customName ?? groups.find(g => g.key === selectedKeys[0])?.name ?? '';

  const toggle = (key: string) =>
    setSelectedKeys(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selected.length < 2) {
      setErrorMsg('Vui lòng chọn ít nhất 2 người để gộp.');
      return;
    }
    if (!groupName.trim()) {
      setErrorMsg('Vui lòng nhập tên chung cho nhóm.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await onMerge(selected.flatMap(g => g.debts.map(d => d.id)), groupName.trim());
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể gộp các khoản nợ.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2 style={{ fontSize: '18px', fontWeight: 700 }}>Gộp người</h2>
          <button className="modal-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '16px', lineHeight: 1.5 }}>
          Chọn những tên thuộc về cùng một người. Từng khoản nhỏ vẫn được giữ nguyên và có thể tách ra lại.
        </p>

        <form onSubmit={handleSubmit}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
            {groups.map(g => {
              const isSelected = selectedKeys.includes(g.key);
              return (
                <label
                  key={g.key}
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
                    onChange={() => toggle(g.key)}
                    style={{ width: '18px', height: '18px', accentColor: 'var(--primary)', flexShrink: 0 }}
                  />
                  <span style={{ flex: 1, minWidth: 0, fontSize: '14px', fontWeight: 600, wordBreak: 'break-word' }}>
                    {g.name}
                    <span style={{ display: 'block', fontSize: '11px', fontWeight: 500, color: 'var(--text-secondary)' }}>
                      {g.debts.length} khoản
                    </span>
                  </span>
                  <span style={{ fontSize: '14px', fontWeight: 700 }}>{formatCurrency(g.total)}</span>
                </label>
              );
            })}
          </div>

          <div className="form-group">
            <label htmlFor="debt-group-name">TÊN CHUNG</label>
            <input
              id="debt-group-name"
              type="text"
              value={groupName}
              onChange={e => setCustomName(e.target.value)}
              placeholder="Ví dụ: An"
              className="form-input"
            />
          </div>

          {errorMsg && (
            <div style={{
              background: 'rgba(244, 63, 94, 0.15)',
              border: '1px solid rgba(244, 63, 94, 0.2)',
              color: 'var(--expense-color)',
              padding: '12px',
              borderRadius: '12px',
              fontSize: '14px',
              fontWeight: 500,
              marginBottom: '16px'
            }}>
              {errorMsg}
            </div>
          )}

          <button type="submit" className="button-primary" style={{ width: '100%' }} disabled={isSubmitting}>
            {isSubmitting ? 'Đang gộp...' : `Gộp ${selected.length > 1 ? `${selected.length} người` : 'lại'}`}
          </button>
        </form>
      </div>
    </div>
  );
};
