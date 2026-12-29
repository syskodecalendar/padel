import { useTranslation } from 'react-i18next'

function ScoreboardTicker() {
  const { t } = useTranslation('home')
  const items = [
    t('tickerBookingCourts'),
    t('tickerOpenDaily'),
    t('tickerLiveAvailability'),
    t('tickerInstantConfirmation'),
    t('tickerBookByDuration'),
  ]

  return (
    <section className="overflow-hidden border-y border-[var(--kc-outline)] bg-[var(--kc-primary)] py-4">
      <div className="ticker-track flex whitespace-nowrap">
        {[...items, ...items].map((item, index) => (
          <div key={`${item}-${index}`} className="mx-10 inline-flex items-center gap-8">
            <span className="font-mono text-sm font-bold text-[var(--kc-text)]">{item}</span>
            <span className="h-2 w-2 rounded-full bg-[var(--kc-text)]" />
          </div>
        ))}
      </div>
    </section>
  )
}

export default ScoreboardTicker
