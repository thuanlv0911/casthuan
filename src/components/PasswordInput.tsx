import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

type PasswordInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'>;

export const PasswordInput: React.FC<PasswordInputProps> = props => {
  const [isVisible, setIsVisible] = useState<boolean>(false);

  return (
    <div className="password-input">
      <input {...props} type={isVisible ? 'text' : 'password'} className="form-input" autoCapitalize="none" spellCheck={false} />
      <button type="button" onClick={() => setIsVisible(!isVisible)} aria-label={isVisible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>
        {isVisible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
};
