import React, { useState } from 'react';
import { authApi } from '../services/api';
import type { User } from '../services/api';
import { FormMessage } from '../components/FormMessage';
import { PasswordInput } from '../components/PasswordInput';

interface AuthScreenProps {
  onLogin: (user: User) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onLogin }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState<string>('');
  const [displayName, setDisplayName] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const isRegister = mode === 'register';

  const switchMode = () => {
    setMode(isRegister ? 'login' : 'register');
    setPassword('');
    setConfirmPassword('');
    setMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRegister && password !== confirmPassword) {
      setMessage({ type: 'error', text: 'Hai lần nhập mật khẩu không giống nhau.' });
      return;
    }

    setIsSubmitting(true);
    setMessage(null);
    try {
      if (isRegister) {
        const text = await authApi.register(username, displayName, password);
        setMode('login');
        setPassword('');
        setConfirmPassword('');
        setMessage({ type: 'success', text });
      } else {
        onLogin(await authApi.login(username, password));
        return;
      }
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Có lỗi xảy ra, vui lòng thử lại.' });
    }
    setIsSubmitting(false);
  };

  return (
    <main style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '40px 24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '32px' }}>
        <div style={{
          width: '40px',
          height: '40px',
          borderRadius: '10px',
          background: 'linear-gradient(135deg, var(--primary-fill) 0%, var(--primary-hover) 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--on-primary)',
          fontWeight: 800,
          fontSize: '20px'
        }}>
          C
        </div>
        <span style={{ fontSize: '20px', fontWeight: 800, letterSpacing: '-0.02em' }}>casthuan</span>
      </div>

      <h1 style={{ fontSize: '24px', marginBottom: '20px' }}>{isRegister ? 'Tạo tài khoản' : 'Đăng nhập'}</h1>

      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="auth-username">TÊN ĐĂNG NHẬP</label>
          <input
            id="auth-username"
            type="text"
            value={username}
            onChange={e => setUsername(e.target.value)}
            className="form-input"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
          />
        </div>

        {isRegister && (
          <div className="form-group">
            <label htmlFor="auth-display-name">TÊN HIỂN THỊ</label>
            <input
              id="auth-display-name"
              type="text"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              className="form-input"
              autoComplete="name"
              maxLength={50}
              required
            />
          </div>
        )}

        <div className="form-group">
          <label htmlFor="auth-password">MẬT KHẨU</label>
          <PasswordInput
            key={mode} // hidden again after switching between login and register
            id="auth-password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            placeholder={isRegister ? 'Ít nhất 8 ký tự' : undefined}
            minLength={isRegister ? 8 : undefined}
            maxLength={128}
            required
          />
        </div>

        {isRegister && (
          <>
            <div className="form-group">
              <label htmlFor="auth-confirm">NHẬP LẠI MẬT KHẨU</label>
              <PasswordInput
                id="auth-confirm"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                maxLength={128}
                required
              />
            </div>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: '16px' }}>
              Tài khoản cần quản trị viên duyệt trước khi dùng. Quản trị viên có thể xem dữ liệu tài chính bạn nhập vào ứng dụng.
            </p>
          </>
        )}

        {message && <FormMessage type={message.type}>{message.text}</FormMessage>}

        <button type="submit" className="button-primary" style={{ width: '100%', padding: '16px' }} disabled={isSubmitting}>
          {isSubmitting ? 'Đang xử lý...' : isRegister ? 'Đăng ký' : 'Đăng nhập'}
        </button>
      </form>

      <button
        type="button"
        onClick={switchMode}
        style={{
          background: 'none',
          border: 'none',
          color: 'var(--primary)',
          padding: '16px',
          marginTop: '8px',
          fontSize: '14px',
          fontWeight: 600,
          fontFamily: 'var(--font-sans)',
          cursor: 'pointer'
        }}
      >
        {isRegister ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng ký'}
      </button>
    </main>
  );
};
