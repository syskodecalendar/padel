import React, { useState } from 'react';
import { ChevronDown, Eye, EyeOff } from 'lucide-react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  wrapperClassName?: string;
  /** Eye toggle when `type="password"` */
  showPasswordToggle?: boolean;
}

/**
 * DESIGN.md input spec:
 *  Pure White bg, 1px border (#E2E8F0).
 *  On focus: border transitions to Gold with a soft 2px outer glow.
 */
export const Input: React.FC<InputProps> = ({
  label,
  error,
  hint,
  leftIcon,
  rightIcon,
  showPasswordToggle = false,
  wrapperClassName = '',
  className = '',
  id,
  type = 'text',
  ...props
}) => {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');
  const usePwToggle = showPasswordToggle && type === 'password';
  const inputType = usePwToggle && passwordVisible ? 'text' : type;
  const padRight = usePwToggle ? 'pr-10' : rightIcon ? 'pr-9' : 'pr-3';

  return (
    <div className={`flex min-w-0 flex-col gap-1 ${wrapperClassName}`}>
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-slate-700">
          {label}
          {props.required && <span className="text-red-500 ml-1">*</span>}
        </label>
      )}
      <div className="relative min-w-0">
        {leftIcon && (
          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
            {leftIcon}
          </div>
        )}
        <input
          id={inputId}
          type={inputType}
          className={`w-full border rounded-lg text-sm text-slate-800 placeholder-slate-400 transition-all duration-150
            focus:outline-none focus:ring-2 focus:ring-gold-500/30 focus:border-gold-500/70
            ${error ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white hover:border-slate-300'}
            ${leftIcon ? 'pl-9' : 'pl-3'}
            ${padRight}
            py-2 ${className}`}
          {...props}
        />
        {rightIcon && !usePwToggle && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
            {rightIcon}
          </div>
        )}
        {usePwToggle && (
          <button
            type="button"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500/40"
            onClick={() => setPasswordVisible(v => !v)}
            aria-label={passwordVisible ? 'Hide password' : 'Show password'}
          >
            {passwordVisible ? <EyeOff className="h-4 w-4" strokeWidth={2} /> : <Eye className="h-4 w-4" strokeWidth={2} />}
          </button>
        )}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
};

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  wrapperClassName?: string;
  options: { value: string; label: string }[];
  placeholder?: string;
}

export const Select: React.FC<SelectProps> = ({
  label,
  error,
  hint,
  wrapperClassName = '',
  className = '',
  options,
  placeholder,
  id,
  ...props
}) => {
  const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');
  return (
    <div className={`flex flex-col gap-1 ${wrapperClassName}`}>
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-slate-700">
          {label}
          {props.required && <span className="text-red-500 ml-1">*</span>}
        </label>
      )}
      <div className="relative">
        <select
          id={inputId}
          className={`w-full border rounded-lg text-sm text-slate-800 transition-all duration-150
            focus:outline-none focus:ring-2 focus:ring-gold-500/30 focus:border-gold-500/70
            pl-3 pr-9 py-2 appearance-none bg-white cursor-pointer
            ${error ? 'border-red-300 bg-red-50' : 'border-slate-200 hover:border-slate-300'}
            ${className}`}
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
};

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
  wrapperClassName?: string;
}

export const Textarea: React.FC<TextareaProps> = ({
  label,
  error,
  hint,
  wrapperClassName = '',
  className = '',
  id,
  ...props
}) => {
  const inputId = id || label?.toLowerCase().replace(/\s+/g, '-');
  return (
    <div className={`flex flex-col gap-1 ${wrapperClassName}`}>
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-slate-700">
          {label}
          {props.required && <span className="text-red-500 ml-1">*</span>}
        </label>
      )}
      <textarea
        id={inputId}
        className={`w-full border rounded-lg text-sm text-slate-800 placeholder-slate-400 transition-all duration-150
          focus:outline-none focus:ring-2 focus:ring-gold-500/30 focus:border-gold-500/70
          px-3 py-2 resize-none
          ${error ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white hover:border-slate-300'}
          ${className}`}
        rows={props.rows || 3}
        {...props}
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
};
