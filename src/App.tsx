import { useCallback, useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { BottomNav } from './components/BottomNav';
import { Dashboard } from './pages/Dashboard';
import { Transactions } from './pages/Transactions';
import { Wallets } from './pages/Wallets';
import { Analytics } from './pages/Analytics';
import { TransactionForm } from './components/TransactionForm';
import { CategoryManager } from './components/CategoryManager';
import { AccountModal } from './components/AccountModal';
import { AdminModal } from './components/AdminModal';
import { AuthScreen } from './pages/AuthScreen';
import { AlertCircle, RefreshCw, CheckCircle2, Info, CircleUserRound } from 'lucide-react';
import { SESSION_EXPIRED_EVENT, adminApi, authApi } from './services/api';
import type { ManagedUser, Transaction, User } from './services/api';

interface AppContentProps {
  user: User;
  onViewUser: (user: User | null) => void;
  onLogout: () => Promise<void>;
}

function AppContent({ user, onViewUser, onLogout }: AppContentProps) {
  const [openPanel, setOpenPanel] = useState<'account' | 'admin' | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [isAddTxOpen, setIsAddTxOpen] = useState(false);
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const { activeTab, error, isLoading, refreshData, toasts, owner, isReadOnly } = useApp();

  const handleUsersLoaded = useCallback((users: ManagedUser[]) => {
    setPendingCount(users.filter(u => u.status === 'pending').length);
  }, []);

  // Lets the admin notice new sign-ups without opening the account list
  useEffect(() => {
    if (user.role === 'admin') adminApi.getUsers().then(handleUsersLoaded).catch(console.error);
  }, [user.role, handleUsersLoaded]);

  const handleOpenEdit = (tx: Transaction) => {
    setEditingTransaction(tx);
    setIsAddTxOpen(true);
  };

  const handleCloseForm = () => {
    setIsAddTxOpen(false);
    setEditingTransaction(null);
  };

  return (
    <>
      {/* Top Header */}
      <header 
        className="glass-panel" 
        style={{
          position: 'sticky',
          top: 0,
          left: 0,
          right: 0,
          height: '60px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 20px',
          borderBottom: '1px solid var(--card-border)',
          zIndex: 80,
          borderBottomLeftRadius: '16px',
          borderBottomRightRadius: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{
            width: '32px',
            height: '32px',
            borderRadius: '8px',
            background: 'linear-gradient(135deg, var(--primary-fill) 0%, var(--primary-hover) 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--on-primary)',
            fontWeight: 800,
            fontSize: '16px'
          }}>
            C
          </div>
          <span style={{ fontSize: '16px', fontWeight: 800, letterSpacing: '-0.02em' }}>casthuan</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <button 
            onClick={refreshData}
            aria-label="Làm mới dữ liệu"
            disabled={isLoading}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              padding: '8px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            className={`refresh-btn ${isLoading ? 'spinning' : ''}`}
          >
            <RefreshCw size={16} />
          </button>
          <button
            onClick={() => setOpenPanel('account')}
            aria-label={pendingCount > 0 ? `Tài khoản, ${pendingCount} người chờ duyệt` : 'Tài khoản'}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              padding: '8px',
              display: 'flex',
              position: 'relative',
            }}
          >
            <CircleUserRound size={20} />
            {pendingCount > 0 && (
              <span style={{
                position: 'absolute',
                top: '2px',
                right: '0',
                minWidth: '16px',
                height: '16px',
                padding: '0 4px',
                borderRadius: '8px',
                background: 'var(--expense-color)',
                color: '#fff',
                fontSize: '10px',
                fontWeight: 700,
                lineHeight: '16px',
              }}>
                {pendingCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {isReadOnly && (
        <div style={{
          position: 'sticky',
          top: '60px',
          zIndex: 70,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          padding: '10px 20px',
          background: '#3b2f0b',
          color: '#fcd34d',
          fontSize: '13px',
          fontWeight: 600,
        }}>
          <span style={{ minWidth: 0, wordBreak: 'break-word' }}>Đang xem dữ liệu của {owner.displayName} (chỉ xem)</span>
          <button
            onClick={() => onViewUser(null)}
            style={{
              background: '#fcd34d',
              color: '#3b2f0b',
              border: 'none',
              borderRadius: '8px',
              padding: '6px 12px',
              fontSize: '13px',
              fontWeight: 700,
              fontFamily: 'var(--font-sans)',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            Về dữ liệu của tôi
          </button>
        </div>
      )}

      {/* Global Error Banner */}
      {error && (
        <div style={{
          margin: '12px 20px 0 20px',
          background: 'rgba(244, 63, 94, 0.15)',
          border: '1px solid rgba(244, 63, 94, 0.2)',
          color: 'var(--expense-color)',
          padding: '12px',
          borderRadius: '12px',
          fontSize: '13px',
          fontWeight: 500,
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
        }}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      {/* Main Content Area */}
      <main className={isReadOnly ? 'read-only' : undefined} style={{ flex: 1, overflowY: 'auto' }}>
        {activeTab === 'dashboard' && (
          <Dashboard 
            onOpenManageCategories={() => setIsCategoryManagerOpen(true)} 
            onOpenEdit={handleOpenEdit} 
          />
        )}
        {activeTab === 'transactions' && (
          <Transactions 
            onOpenEdit={handleOpenEdit} 
          />
        )}
        {activeTab === 'wallets' && <Wallets />}
        {activeTab === 'analytics' && <Analytics />}
      </main>

      {/* Bottom Navigation */}
      <BottomNav onOpenAddTransaction={() => setIsAddTxOpen(true)} />

      {/* Add Transaction Modal */}
      <TransactionForm isOpen={isAddTxOpen} onClose={handleCloseForm} editingTransaction={editingTransaction} />

      {/* Category Manager Modal */}
      <CategoryManager isOpen={isCategoryManagerOpen} onClose={() => setIsCategoryManagerOpen(false)} />

      {openPanel === 'account' && (
        <AccountModal
          user={user}
          pendingCount={pendingCount}
          onClose={() => setOpenPanel(null)}
          onOpenAdmin={() => setOpenPanel('admin')}
          onLogout={onLogout}
        />
      )}
      {openPanel === 'admin' && (
        <AdminModal
          currentUser={user}
          onClose={() => setOpenPanel(null)}
          onViewUser={onViewUser}
          onUsersLoaded={handleUsersLoaded}
        />
      )}

      {/* Toast Container */}
      <div 
        className="toast-container"
        style={{
          position: 'fixed',
          bottom: '90px',
          right: '16px',
          zIndex: 99999,
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          pointerEvents: 'none',
          maxWidth: '300px',
          width: 'calc(100% - 32px)',
        }}
      >
        {toasts.map(toast => (
          <div
            key={toast.id}
            style={{
              pointerEvents: 'auto',
              background: toast.type === 'success' 
                ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' 
                : toast.type === 'error' 
                ? 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)' 
                : 'linear-gradient(135deg, var(--primary-fill) 0%, var(--primary-hover) 100%)',
              borderRadius: '12px',
              padding: '12px 16px',
              boxShadow: toast.type === 'success'
                ? '0 10px 20px rgba(16, 185, 129, 0.3)'
                : toast.type === 'error'
                ? '0 10px 20px rgba(239, 68, 68, 0.3)'
                : '0 10px 20px var(--primary-shadow)',
              color: toast.type === 'info' ? 'var(--on-primary)' : '#ffffff',
              fontSize: '13px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              animation: 'toastSlideUp 0.35s cubic-bezier(0.16, 1, 0.3, 1) forwards',
            }}
          >
            {toast.type === 'success' && <CheckCircle2 size={16} style={{ flexShrink: 0 }} />}
            {toast.type === 'error' && <AlertCircle size={16} style={{ flexShrink: 0 }} />}
            {toast.type === 'info' && <Info size={16} style={{ flexShrink: 0 }} />}
            <span style={{ flex: 1, fontWeight: 500 }}>{toast.message}</span>
          </div>
        ))}
      </div>

      <style>{`
        .refresh-btn:active {
          background: rgb(var(--overlay) / 0.05);
        }
        .spinning {
          animation: spin 1s linear infinite;
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes toastSlideUp {
          from {
            transform: translateY(40px);
            opacity: 0;
          }
          to {
            transform: translateY(0);
            opacity: 1;
          }
        }
        @media (min-width: 480px) {
          .toast-container {
            right: calc(50% - 240px + 16px) !important;
          }
        }
      `}</style>
    </>
  );
}

function App() {
  // undefined while checking the saved session, null when signed out
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [viewedUser, setViewedUser] = useState<User | null>(null);
  const [startError, setStartError] = useState<string | null>(null);

  const signOut = useCallback(() => {
    setUser(null);
    setViewedUser(null);
  }, []);

  useEffect(() => {
    authApi.me().then(setUser).catch((err: Error) => setStartError(err.message));
    window.addEventListener(SESSION_EXPIRED_EVENT, signOut);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, signOut);
  }, [signOut]);

  if (user === undefined) {
    return (
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px', padding: '24px', color: 'var(--text-secondary)', textAlign: 'center' }}>
        <p>{startError ?? 'Đang tải...'}</p>
        {startError && <button className="button-secondary" onClick={() => window.location.reload()}>Thử lại</button>}
      </main>
    );
  }

  if (!user) return <AuthScreen onLogin={setUser} />;

  const owner = viewedUser ?? user;
  return (
    <AppProvider key={owner.id} owner={owner} isReadOnly={viewedUser !== null}>
      <AppContent
        user={user}
        onViewUser={setViewedUser}
        onLogout={async () => {
          await authApi.logout();
          signOut();
        }}
      />
    </AppProvider>
  );
}

export default App;
