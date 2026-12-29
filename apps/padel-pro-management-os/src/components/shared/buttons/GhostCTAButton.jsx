function GhostCTAButton({ children, className = '', ...props }) {
  return (
    <button
      className={`rounded-full border border-white/20 bg-white/10 px-6 py-3 text-xs font-bold uppercase tracking-[0.2em] text-white transition-colors hover:bg-white/20 ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}

export default GhostCTAButton
