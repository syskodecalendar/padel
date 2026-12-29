import { useBooking } from '../../booking/context/BookingContext'
import { useTranslation } from 'react-i18next'
import { formatBhd } from '../../utils/currency'

function AppliedOfferBanner() {
  const { t, i18n } = useTranslation('booking')
  const { quote, state } = useBooking()
  const offer = quote?.appliedOffer
  if (!offer || !state.court) return null

  const discount = Number(quote.discountMinor ?? 0) / 100
  if (discount <= 0) return null

  return (
    <div className="rounded-2xl border border-[color-mix(in_srgb,var(--kc-primary)_35%,transparent)] bg-[color-mix(in_srgb,var(--kc-primary)_12%,transparent)] px-4 py-3">
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--kc-primary)]">{t('offerApplied')}</p>
      <p className="mt-1 text-sm font-semibold text-[var(--kc-text)]">{offer.title}</p>
      <p className="mt-0.5 text-xs text-[var(--kc-text-variant)]">
        {t('offerSavings', { amount: formatBhd(discount, i18n.language) })}
      </p>
    </div>
  )
}

export default AppliedOfferBanner
