import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { addonQtyKey } from '../../booking/data'
import { useBooking } from '../../booking/context/BookingContext'
import { formatBhd } from '../../utils/currency'

function QtyStepper({
  qty,
  atMax,
  disabled,
  decreaseLabel,
  increaseLabel,
  onDelta
}: {
  qty: number
  atMax: boolean
  disabled: boolean
  decreaseLabel: string
  increaseLabel: string
  onDelta: (delta: 1 | -1) => void
}) {
  return (
    <div className="inline-flex w-fit shrink-0 items-center overflow-hidden rounded-md border border-[var(--kc-outline)] bg-[var(--kc-surface)] sm:rounded-lg">
      <button
        type="button"
        onClick={() => onDelta(-1)}
        disabled={qty === 0}
        aria-label={decreaseLabel}
        className="flex h-7 w-7 shrink-0 items-center justify-center border-r border-[var(--kc-outline)] text-sm leading-none text-[var(--kc-text)] disabled:opacity-40 sm:h-9 sm:w-9 sm:text-base"
      >
        -
      </button>
      <span className="w-7 shrink-0 text-center text-xs font-semibold tabular-nums text-[var(--kc-text)] sm:w-10 sm:text-sm">
        {qty}
      </span>
      <button
        type="button"
        onClick={() => onDelta(1)}
        disabled={atMax || disabled}
        aria-label={increaseLabel}
        className="flex h-7 w-7 shrink-0 items-center justify-center border-l border-[var(--kc-outline)] text-sm leading-none text-[var(--kc-text)] disabled:opacity-40 sm:h-9 sm:w-9 sm:text-base"
      >
        +
      </button>
    </div>
  )
}

function AddOnSelector() {
  const { t, i18n } = useTranslation('booking')
  const { state, bookableEquipment, addonsLoading, addonsError, quote, updateAddonQty } = useBooking()
  const visible = bookableEquipment.filter((item) => item.rentEnabled || item.saleEnabled)

  return (
    <div>
      <div className="mb-3">
        <p className="text-[10px] uppercase tracking-[0.25em] text-[var(--kc-primary)]">{t('step05Optional')}</p>
        <h2 className="font-display text-2xl font-bold uppercase text-[var(--kc-text)] sm:text-3xl">
          {t('addEquipmentTitle')}
        </h2>
      </div>

      {addonsLoading ? (
        <p className="text-sm text-[var(--kc-text-variant)]">{t('loadingAddons')}</p>
      ) : addonsError ? (
        <p className="text-sm text-red-400">{addonsError}</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-[var(--kc-text-variant)]">{t('noAddonsAvailable')}</p>
      ) : (
        <motion.div initial={false} className="flex flex-wrap gap-2">
          {visible.map((item) => {
            const rentQty = state.addons[addonQtyKey(item.id, 'RENT')] ?? state.addons[item.id] ?? 0
            const saleQty = state.addons[addonQtyKey(item.id, 'SALE')] ?? 0
            const rentQuote = quote?.addonLines?.find(
              (line) => line.equipmentId === item.id && (line.fulfillmentType ?? 'RENT') === 'RENT'
            )
            const saleQuote = quote?.addonLines?.find(
              (line) => line.equipmentId === item.id && line.fulfillmentType === 'SALE'
            )
            const availabilityRow = quote?.addonAvailability?.find((row) => row.equipmentId === item.id)
            const rentAvailable = availabilityRow?.availableRentQuantity ?? item.maxQty
            const saleAvailable = availabilityRow?.availableSalePacks ?? item.maxSalePacks
            const rentTotal = rentQuote
              ? Number(rentQuote.lineTotalMinor) / 100
              : item.unitPrice * rentQty
            const saleTotal = saleQuote
              ? Number(saleQuote.lineTotalMinor) / 100
              : item.salePackPrice * saleQty
            return (
              <div
                key={item.id}
                className="w-full rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface-low)] px-3 py-3 sm:px-4"
              >
                <div className="mb-3 flex items-center gap-3">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="h-11 w-11 shrink-0 rounded-xl border border-[var(--kc-outline)] object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--kc-outline)] bg-[color:color-mix(in_srgb,var(--kc-primary)_20%,var(--kc-surface-low))] text-lg"
                      aria-hidden
                    >
                      +
                    </div>
                  )}
                  <p className="text-sm font-semibold text-[var(--kc-text)]">{item.name}</p>
                </div>

                {item.rentEnabled && (
                  <div className="grid items-center gap-3 border-t border-[var(--kc-outline)] py-3 sm:grid-cols-[1fr_auto_auto]">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--kc-text)]">{t('rent')}</p>
                      <p className="text-xs text-[var(--kc-text-variant)]">
                        {t('pricePerUnitSession', { price: formatBhd(item.unitPrice, i18n.language) })}
                      </p>
                      <p className="text-[11px] text-[var(--kc-text-variant)]">
                        {rentAvailable > 0
                          ? t('availableForSlot', { count: rentAvailable })
                          : t('outOfStockForSlot')}
                      </p>
                    </div>
                    <QtyStepper
                      qty={rentQty}
                      atMax={rentQty >= rentAvailable}
                      disabled={rentAvailable === 0}
                      decreaseLabel={t('ariaDecreaseQty', { name: item.name })}
                      increaseLabel={t('ariaIncreaseQty', { name: item.name })}
                      onDelta={(delta) => updateAddonQty(item.id, delta, 'RENT')}
                    />
                    <p className="shrink-0 text-right text-sm font-semibold text-[var(--kc-text)]">
                      {formatBhd(rentTotal, i18n.language)}
                    </p>
                  </div>
                )}

                {item.saleEnabled && (
                  <div className="grid items-center gap-3 border-t border-[var(--kc-outline)] py-3 sm:grid-cols-[1fr_auto_auto]">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--kc-text)]">{t('buy')}</p>
                      <p className="text-xs text-[var(--kc-text-variant)]">
                        {t('pricePerPack', {
                          price: formatBhd(item.salePackPrice, i18n.language),
                          size: item.salePackSize
                        })}
                      </p>
                      <p className="text-[11px] text-[var(--kc-text-variant)]">
                        {saleAvailable > 0
                          ? t('packsAvailable', { count: saleAvailable })
                          : t('outOfStockForSlot')}
                      </p>
                    </div>
                    <QtyStepper
                      qty={saleQty}
                      atMax={saleQty >= saleAvailable}
                      disabled={saleAvailable === 0}
                      decreaseLabel={t('ariaDecreaseQty', { name: item.name })}
                      increaseLabel={t('ariaIncreaseQty', { name: item.name })}
                      onDelta={(delta) => updateAddonQty(item.id, delta, 'SALE')}
                    />
                    <p className="shrink-0 text-right text-sm font-semibold text-[var(--kc-text)]">
                      {formatBhd(saleTotal, i18n.language)}
                    </p>
                  </div>
                )}
              </div>
            )
          })}
        </motion.div>
      )}
    </div>
  )
}

export default AddOnSelector
