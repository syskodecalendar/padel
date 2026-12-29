function Button({ variant = 'primary', className = '', children, ...props }) {
  const variants = {
    primary: 'bg-[var(--ptc-accent)] text-white hover:brightness-95',
    ghost: 'border border-[var(--ptc-border)] bg-white text-[var(--ptc-text)] hover:bg-[var(--ptc-accent-soft)]',
    'ghost-dark': 'border border-white/60 bg-black/45 text-white hover:bg-black/65',
    success: 'bg-[var(--ptc-success)] text-white hover:brightness-95',
    disabled: 'bg-zinc-100 text-zinc-500 cursor-not-allowed',
  }

  return (
    <button
      className={`inline-flex items-center justify-center rounded-md px-6 py-2.5 text-xs font-semibold transition ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}

export default Button
