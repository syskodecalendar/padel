import { Link } from 'react-router-dom'

function PrimaryCTAButton({ children, className = '', ...props }) {
  const { to, href, ...restProps } = props
  const classes = `rounded-full bg-[var(--kc-primary)] px-6 py-3 text-xs font-bold uppercase tracking-[0.2em] text-[var(--kc-text)] transition-transform active:scale-95 ${className}`

  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={classes} {...restProps}>
        {children}
      </a>
    )
  }

  if (to) {
    return (
      <Link to={to} className={classes} {...restProps}>
        {children}
      </Link>
    )
  }

  return (
    <button
      className={classes}
      {...restProps}
    >
      {children}
    </button>
  )
}

export default PrimaryCTAButton
