import React, { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { adminApi } from '../services/api';
import type { ManagedUser, User } from '../services/api';
import { formatCurrency } from '../utils/format';
import { FormMessage } from './FormMessage';

interface AdminModalProps {
  currentUser: User;
  onClose: () => void;
  onViewUser: (user: User) => void;
  onUsersLoaded: (users: ManagedUser[]) => void;
}

const STATUS: Record<User['status'], { label: string; color: string; order: number }> = {
  pending: { label: 'Chờ duyệt', color: 'var(--warning)', order: 0 },
  active: { label: 'Đang hoạt động', color: 'var(--income-color)', order: 1 },
  locked: { label: 'Đã khóa', color: 'var(--expense-color)', order: 2 },
};

const formatDay = (value?: string) => value ? new Date(value).toLocaleDateString('vi-VN') : 'chưa có';

const smallButton: React.CSSProperties = { padding: '8px 12px', fontSize: '13px', borderRadius: '10px', boxShadow: 'none' };

export const AdminModal: React.FC<AdminModalProps> = ({ currentUser, onClose, onViewUser, onUsersLoaded }) => {
  const [users, setUsers] = useState<ManagedUser[] | null>(null);
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resettingId, setResettingId] = useState<string | null>(null);
  const [tempPassword, setTempPassword] = useState<string>('');

  const load = useCallback(async () => {
    try {
      const list = await adminApi.getUsers();
      setUsers([...list].sort((a, b) => STATUS[a.status].order - STATUS[b.status].order));
      onUsersLoaded(list);
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Không tải được danh sách tài khoản.' });
    }
  }, [onUsersLoaded]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the request finishes
    load();
  }, [load]);

  const run = async (id: string, action: () => Promise<unknown>, successText: string) => {
    setBusyId(id);
    setMessage(null);
    try {
      await action();
      await load();
      setMessage({ type: 'success', text: successText });
      return true;
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Có lỗi xảy ra, vui lòng thử lại.' });
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = (u: ManagedUser) => {
    if (window.confirm(`Từ chối và xóa đăng ký của "${u.displayName}" (${u.username})?`)) {
      run(u.id, () => adminApi.rejectUser(u.id), `Đã từ chối ${u.displayName}.`);
    }
  };

  const handleLock = (u: ManagedUser) => {
    if (window.confirm(`Khóa tài khoản "${u.displayName}"? Họ sẽ bị đăng xuất ngay, dữ liệu vẫn được giữ.`)) {
      run(u.id, () => adminApi.setStatus(u.id, 'locked'), `Đã khóa ${u.displayName}.`);
    }
  };

  const handleResetPassword = async (e: React.FormEvent, u: ManagedUser) => {
    e.preventDefault();
    const text = `Đã đặt mật khẩu mới cho ${u.displayName}. Hãy gửi cho họ và nhắc họ đổi lại.`;
    if (await run(u.id, () => adminApi.resetPassword(u.id, tempPassword), text)) {
      setResettingId(null);
      setTempPassword('');
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2 style={{ fontSize: '18px' }}>Quản lý tài khoản</h2>
          <button className="modal-close" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        {message && <FormMessage type={message.type}>{message.text}</FormMessage>}
        {!users && !message && <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Đang tải...</p>}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {users?.map(u => {
            const isSelf = u.id === currentUser.id;
            const isBusy = busyId === u.id;
            return (
              <div key={u.id} style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)', borderRadius: '16px', padding: '14px 16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '15px', fontWeight: 700, wordBreak: 'break-word' }}>
                      {u.displayName}{isSelf && ' (bạn)'}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)', wordBreak: 'break-word' }}>{u.username}</div>
                  </div>
                  <span style={{ fontSize: '12px', fontWeight: 600, color: STATUS[u.status].color, flexShrink: 0 }}>
                    {STATUS[u.status].label}
                  </span>
                </div>

                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.6, marginTop: '8px' }}>
                  {u.status === 'pending' ? `Đăng ký ngày ${formatDay(u.createdAt)}` : (
                    <>
                      <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(u.stats.balance)}</strong> trong {u.stats.wallets} ví, {u.stats.transactions} giao dịch, {u.stats.debts} khoản nợ
                      <br />Đăng nhập gần nhất: {formatDay(u.lastLoginAt)}
                    </>
                  )}
                </div>

                {!isSelf && u.role !== 'admin' && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px' }}>
                    {u.status === 'pending' ? (
                      <>
                        <button type="button" className="button-primary" style={smallButton} disabled={isBusy}
                          onClick={() => run(u.id, () => adminApi.setStatus(u.id, 'active'), `Đã duyệt ${u.displayName}.`)}>
                          Duyệt
                        </button>
                        <button type="button" className="button-secondary" style={smallButton} disabled={isBusy} onClick={() => handleReject(u)}>
                          Từ chối
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="button-primary" style={smallButton} onClick={() => onViewUser(u)}>
                          Xem dữ liệu
                        </button>
                        <button type="button" className="button-secondary" style={smallButton} disabled={isBusy}
                          onClick={() => { setResettingId(resettingId === u.id ? null : u.id); setTempPassword(''); }}>
                          Đặt lại mật khẩu
                        </button>
                        {u.status === 'active' ? (
                          <button type="button" className="button-secondary" style={smallButton} disabled={isBusy} onClick={() => handleLock(u)}>
                            Khóa
                          </button>
                        ) : (
                          <button type="button" className="button-secondary" style={smallButton} disabled={isBusy}
                            onClick={() => run(u.id, () => adminApi.setStatus(u.id, 'active'), `Đã mở khóa ${u.displayName}.`)}>
                            Mở khóa
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}

                {resettingId === u.id && (
                  <form onSubmit={e => handleResetPassword(e, u)} style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                    <input
                      type="text"
                      value={tempPassword}
                      onChange={e => setTempPassword(e.target.value)}
                      className="form-input"
                      style={{ flex: 1, minWidth: 0, padding: '10px 12px', fontSize: '14px' }}
                      placeholder="Mật khẩu tạm, từ 8 ký tự"
                      aria-label={`Mật khẩu tạm cho ${u.displayName}`}
                      autoComplete="off"
                      minLength={8}
                      maxLength={128}
                      required
                    />
                    <button type="submit" className="button-primary" style={smallButton} disabled={isBusy}>Lưu</button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
