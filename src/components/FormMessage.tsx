import React from 'react';

interface FormMessageProps {
  type: 'error' | 'success';
  children: React.ReactNode;
}

export const FormMessage: React.FC<FormMessageProps> = ({ type, children }) => (
  <div
    role={type === 'error' ? 'alert' : 'status'}
    style={{
      background: type === 'error' ? 'var(--expense-bg)' : 'var(--income-bg)',
      color: type === 'error' ? 'var(--expense-color)' : 'var(--income-color)',
      padding: '12px',
      borderRadius: '12px',
      fontSize: '14px',
      fontWeight: 500,
      lineHeight: 1.5,
      marginBottom: '16px'
    }}
  >
    {children}
  </div>
);
