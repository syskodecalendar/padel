import { useTranslation } from 'react-i18next'

type OfferHintBadgeProps = {
  className?: string
  variant?: 'default' | 'onPrimary'
}

function OfferHintBadge({ className = '', variant = 'default' }: OfferHintBadgeProps) {
  const { t } = useTranslation('booking')
  const tone =
    variant === 'onPrimary'
      ? 'bg-[var(--kc-surface)] text-[var(--kc-primary)] ring-1 ring-[color-mix(in_srgb,var(--kc-primary)_45%,transparent)]'
      : 'bg-[var(--kc-primary)] text-[var(--kc-text)] shadow-[0_0_12px_rgba(243,142,54,0.35)]'

  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] ${tone} ${className}`}
    >
      {t('offerBadge')}
    </span>
  )
}

export default OfferHintBadge
