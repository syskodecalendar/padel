import { useTranslation } from 'react-i18next'
import { formatBhd } from '../../utils/currency'
import type { AddonSummaryLine } from '../../booking/addonSummary'

type BookingAddonSummarySectionProps = {
  lines: AddonSummaryLine[]
}

function BookingAddonSummarySection({ lines }: BookingAddonSummarySectionProps) {
  const { t, i18n } = useTranslation('booking')

  return (
    <div className="border-t border-[var(--kc-outline)] pt-2 space-y-1.5">
      <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[var(--kc-text-variant)]">
        {t('addonsSection')}
      </p>
      {lines.length === 0 ? (
        <div className="flex justify-between">
          <span className="text-[var(--kc-text-variant)]">{t('equipment')}</span>
          <span className="font-semibold text-[var(--kc-text)]">{t('summaryNone')}</span>
        </div>
      ) : (
        lines.map((line) => (
          <div key={line.key} className="flex justify-between gap-3">
            <span className="text-[var(--kc-text-variant)]">
              {line.name} <span className="text-[var(--kc-text)]">×{line.quantity}</span>
            </span>
            <span className="shrink-0 font-semibold text-[var(--kc-text)]">
              {formatBhd(line.lineTotal, i18n.language)}
            </span>
          </div>
        ))
      )}
    </div>
  )
}

export default BookingAddonSummarySection
