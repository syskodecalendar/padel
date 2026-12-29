import React from 'react';
import { Loader2 } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'gold';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
}

/**
 * DESIGN.md button spec:
 *  Primary  → Warm Gold bg (#EAB308) + Navy text – no gradient
 *  Secondary → Deep Navy bg + white text
 *  Ghost    → no bg, Navy/Gold text + subtle hover
 */
const variantClasses: Record<string, string> = {
  primary:   'bg-gold-500 hover:bg-gold-400 text-navy-950 font-semibold shadow-sm focus:ring-gold-500/40',
  secondary: 'bg-navy-900 hover:bg-navy-800 text-white shadow-sm focus:ring-navy-800/30',
  ghost:     'bg-transparent hover:bg-slate-100 text-navy-800 focus:ring-navy-800/20',
  danger:    'bg-red-600 hover:bg-red-700 text-white shadow-sm focus:ring-red-500/30',
  outline:   'border border-slate-200 bg-white hover:bg-surface-low text-navy-800 focus:ring-navy-800/20',
  gold:      'bg-gold-500 hover:bg-gold-400 text-navy-950 font-semibold shadow-sm focus:ring-gold-500/40',
};

const sizeClasses: Record<string, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'px-4 py-2 text-sm rounded-lg gap-2',
  lg: 'px-6 py-2.5 text-sm rounded-xl gap-2',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  iconRight,
  className = '',
  children,
  disabled,
  ...props
}) => {
  return (
    <button
      className={`inline-flex items-center justify-center font-medium transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : icon}
      {children}
      {iconRight && !loading && iconRight}
    </button>
  );
};
