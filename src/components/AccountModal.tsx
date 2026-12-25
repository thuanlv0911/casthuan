import React, { useState } from 'react';
import { LogOut, Palette, Users, X } from 'lucide-react';
import { authApi } from '../services/api';
import type { User } from '../services/api';
import { AppearancePicker } from './AppearancePicker';
import { FormMessage } from './FormMessage';

interface AccountModalProps {
  user: User;
  pendingCount: number;
  onClose: () => void;
  onOpenAdmin: () => void;
  onLogout: () => Promise<void>;
}

export const AccountModal: React.FC<AccountModalProps> = ({ user, pendingCount, onClose, onOpenAdmin, onLogout }) => {
  const [isChoosingTheme, setIsChoosingTheme] = useState<boolean>(false);
  const [isChangingPassword, setIsChangingPassword] = useState<boolean>(false);
  const [currentPassword, setCurrentPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const run = async (action: () => Promise<void>) => {
    setIsSubmitting(true);
    setMessage(null);
    try {
      await action();
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Có lỗi xảy ra, vui lòng thử lại.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setMessage({ type: 'error', text: 'Hai lần nhập mật khẩu mới không giống nhau.' });
      return;
    }
    run(async () => {
      await authApi.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setIsChangingPassword(false);
      setMessage({ type: 'success', text: 'Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.' });
    });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ minWidth: 0 }}>
            <h2 style={{ fontSize: '18px', wordBreak: 'break-word' }}>{user.displayName}</h2>
            <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
              {user.username}{user.role === 'admin' && ', quản trị viên'}
            </span>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        {message && <FormMessage type={message.type}>{message.text}</FormMessage>}

        {isChoosingTheme ? (
          <>
            <AppearancePicker />
            <button type="button" className="button-secondary" style={{ width: '100%' }} onClick={() => setIsChoosingTheme(false)}>
              Quay lại
            </button>
          </>
        ) : isChangingPassword ? (
          <form onSubmit={handleChangePassword}>
            <input type="text" value={user.username} autoComplete="username" readOnly hidden />
            {([
              ['account-current', 'MẬT KHẨU HIỆN TẠI', currentPassword, setCurrentPassword, 'current-password'],
              ['account-new', 'MẬT KHẨU MỚI', newPassword, setNewPassword, 'new-password'],
              ['account-confirm', 'NHẬP LẠI MẬT KHẨU MỚI', confirmPassword, setConfirmPassword, 'new-password'],
            ] as const).map(([id, label, value, setValue, autoComplete]) => (
              <div className="form-group" key={id}>
                <label htmlFor={id}>{label}</label>
                <input
                  id={id}
                  type="password"
                  value={value}
                  onChange={e => setValue(e.target.value)}
                  className="form-input"
                  autoComplete={autoComplete}
                  minLength={autoComplete === 'new-password' ? 8 : undefined}
                  maxLength={128}
                  required
                />
              </div>
            ))}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '10px' }}>
              <button type="button" className="button-secondary" onClick={() => { setIsChangingPassword(false); setMessage(null); }}>
                Hủy
              </button>
              <button type="submit" className="button-primary" disabled={isSubmitting}>
                {isSubmitting ? 'Đang lưu...' : 'Đổi mật khẩu'}
              </button>
            </div>
          </form>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {user.role === 'admin' && (
              <button type="button" className="button-primary" onClick={onOpenAdmin}>
                <Users size={16} /> Quản lý tài khoản{pendingCount > 0 && ` (${pendingCount} chờ duyệt)`}
              </button>
            )}
            <button type="button" className="button-secondary" onClick={() => { setIsChoosingTheme(true); setMessage(null); }}>
              <Palette size={16} /> Giao diện và màu sắc
            </button>
            <button type="button" className="button-secondary" onClick={() => { setIsChangingPassword(true); setMessage(null); }}>
              Đổi mật khẩu
            </button>
            <button type="button" className="button-secondary" disabled={isSubmitting} onClick={() => run(onLogout)}>
              <LogOut size={16} /> Đăng xuất
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
