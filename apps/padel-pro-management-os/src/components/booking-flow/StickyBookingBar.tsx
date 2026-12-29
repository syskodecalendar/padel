import { AnimatePresence, motion } from 'framer-motion'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext.jsx'
import { useBooking } from '../../booking/context/BookingContext'
import { addonItemsForApi } from '../../booking/data'
import { formatBhd } from '../../utils/currency'
import SummaryDrawer from './SummaryDrawer'

type StickyBookingBarProps = {
  onConfirm: () => void
}

function StickyBookingBar({ onConfirm }: StickyBookingBarProps) {
  const { t, i18n } = useTranslation(['booking', 'common'])
  const { isAuthReady } = useAuth()
  const { state, bookableEquipment, isReadyToBook, quote } = useBooking()
  const canSubmit = isReadyToBook && isAuthReady
  const [open, setOpen] = useState(false)

  const cells = useMemo(() => {
    const addonParts = addonItemsForApi(state.addons)
      .map((item) => {
        const eq = bookableEquipment.find((row) => row.id === item.equipmentId)
        const name = eq?.name ?? item.equipmentId
        return t(item.fulfillmentType === 'SALE' ? 'booking:addonLineSale' : 'booking:addonLine', {
          name,
          quantity: item.quantity,
          size: eq?.salePackSize ?? 1
        })
      })
    const addonsSummary = addonParts.length > 0 ? addonParts.join(' · ') : t('booking:summaryNone')
    const offerLabel = quote?.appliedOffer?.title ?? t('booking:summaryEmpty')

    return [
      [t('booking:summaryDate'), state.date?.dateLabel ?? t('booking:summaryEmpty')],
      [t('booking:summaryTime'), state.time?.label ?? t('booking:summaryEmpty')],
      [t('booking:summaryCourt'), state.court?.name ?? t('booking:summaryEmpty')],
      [
        t('booking:summaryDuration'),
        state.duration?.minutes ? t('common:minutesShort', { count: state.duration.minutes }) : t('booking:summaryEmpty'),
      ],
      [t('booking:summaryAddons'), addonsSummary],
      ...(state.privacyCurtainsRequested
        ? [[t('booking:summaryPrivacyCurtains'), t('booking:summaryPrivacyCurtainsRequested')] as [string, string]]
        : []),
      [t('booking:summaryOffer'), offerLabel],
    ]
  }, [state, bookableEquipment, quote?.appliedOffer?.title, t])

  return (
    <>
      <aside className="hidden h-fit self-start rounded-xl border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] p-3 md:sticky md:top-24 md:block">
        <p className="text-[10px] uppercase tracking-[0.18em] text-[var(--kc-primary)]">{t('booking:bookingSummary')}</p>
        <div className="mt-2 space-y-1.5">
          {cells.map(([label, value]) => (
            <div key={label} className="rounded-lg border border-[var(--kc-outline)] bg-[var(--kc-surface)] px-2.5 py-1.5">
              <p className="text-[10px] uppercase tracking-[0.14em] text-[var(--kc-text-variant)]">{label}</p>
              <AnimatePresence mode="wait">
                <motion.p
                  key={value}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="mt-0.5 text-xs font-bold text-[var(--kc-text)]"
                >
                  {value || '\u00A0'}
                </motion.p>
              </AnimatePresence>
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-lg border border-[var(--kc-outline)] bg-[var(--kc-surface)] p-2.5">
          {isReadyToBook ? (
            <motion.p
              key={state.totalPrice}
              initial={{ opacity: 0.6, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="font-display text-xl font-bold text-[var(--kc-text)]"
            >
              {formatBhd(state.totalPrice, i18n.language)}
            </motion.p>
          ) : (
            <p className="font-display text-xl font-bold text-[var(--kc-text-variant)]">BHD --</p>
          )}
          <button
            disabled={!canSubmit}
            onClick={onConfirm}
            className={`mt-2.5 w-full rounded-full px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.16em] ${
              canSubmit ? 'bg-[var(--kc-primary)] text-[var(--kc-text)]' : 'bg-[var(--kc-surface-high)] text-[var(--kc-text-variant)]'
            }`}
          >
            {t('booking:confirmBooking')}
          </button>
        </div>
      </aside>

      <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-[var(--kc-outline)] bg-[var(--kc-surface)]/95 p-3 md:hidden">
        <div className="flex items-center justify-between gap-3">
          <button onClick={() => setOpen(true)} className="text-left">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">{t('booking:totalPrice')}</p>
            {isReadyToBook ? (
              <motion.p
                key={state.totalPrice}
                animate={{ scale: [1, 1.04, 1] }}
                className="font-display text-lg font-bold text-[var(--kc-text)]"
              >
                {formatBhd(state.totalPrice, i18n.language)}
              </motion.p>
            ) : (
              <p className="font-display text-lg font-bold text-[var(--kc-text-variant)]">BHD --</p>
            )}
          </button>
          <button
            disabled={!canSubmit}
            onClick={onConfirm}
            className={`rounded-full px-5 py-3 text-xs font-bold uppercase tracking-[0.2em] ${
              canSubmit ? 'bg-[var(--kc-primary)] text-[var(--kc-text)]' : 'bg-[var(--kc-surface-high)] text-[var(--kc-text-variant)]'
            }`}
          >
            {t('common:bookNow')}
          </button>
        </div>
      </div>

      <SummaryDrawer open={open} onClose={() => setOpen(false)}>
        <div className="space-y-3 pb-3">
          {cells.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between border-b border-[var(--kc-outline)] pb-2">
              <span className="text-xs uppercase tracking-[0.15em] text-[var(--kc-text-variant)]">{label}</span>
              <span className="text-sm font-semibold text-[var(--kc-text)]">{value || '\u00A0'}</span>
            </div>
          ))}
          <div className="flex items-center justify-between pt-2">
            <span className="font-display text-sm uppercase text-[var(--kc-text)]">{t('booking:summaryTotal')}</span>
            <span className="font-display text-xl font-bold text-[var(--kc-primary)]">
              {isReadyToBook ? formatBhd(state.totalPrice, i18n.language) : 'BHD --'}
            </span>
          </div>
        </div>
      </SummaryDrawer>
    </>
  )
}

export default StickyBookingBar
