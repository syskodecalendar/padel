import type { BookableEquipment } from './types'

export type AddonSummaryLine = {
  key: string
  name: string
  quantity: number
  lineTotal: number
}

type QuoteAddonLine = {
  equipmentId: string
  name: string
  quantity: number
  lineTotalMinor: string
  fulfillmentType?: string
  packSize?: number
}

export function addonLinesFromQuote(
  addonLines: QuoteAddonLine[] | undefined
): AddonSummaryLine[] {
  if (!addonLines?.length) return []
  return addonLines
    .filter((line) => line.quantity > 0)
    .map((line) => ({
      key: `${line.equipmentId}:${line.fulfillmentType ?? 'RENT'}`,
      name: line.fulfillmentType === 'SALE'
        ? `${line.name} (pack of ${line.packSize ?? 1})`
        : line.name,
      quantity: line.quantity,
      lineTotal: Number(line.lineTotalMinor) / 100
    }))
}

export function addonLinesFromSelection(
  addons: Record<string, number>,
  equipment: BookableEquipment[],
  _durationMinutes = 60
): AddonSummaryLine[] {
  return equipment.flatMap((item) => {
    const rentQty = addons[`${item.id}::RENT`] ?? addons[item.id] ?? 0
    const saleQty = addons[`${item.id}::SALE`] ?? 0
    const lines: AddonSummaryLine[] = []
    if (rentQty > 0) {
      lines.push({
        key: `${item.id}:RENT`,
        name: item.name,
        quantity: rentQty,
        lineTotal: item.unitPrice * rentQty
      })
    }
    if (saleQty > 0) {
      lines.push({
        key: `${item.id}:SALE`,
        name: `${item.name} (pack of ${item.salePackSize})`,
        quantity: saleQty,
        lineTotal: item.salePackPrice * saleQty
      })
    }
    return lines
  })
}

export function addonLinesFromBookingRow(row: unknown): AddonSummaryLine[] {
  if (!row || typeof row !== 'object') return []
  const items = (row as { addonItems?: unknown }).addonItems
  if (!Array.isArray(items) || items.length === 0) return []
  return items
    .filter((item) => Number((item as { quantity?: number }).quantity ?? 0) > 0)
    .map((item, index) => {
      const rowItem = item as {
        id?: string
        equipmentId?: string
        name?: string
        equipment?: { name?: string }
        quantity?: number
        totalMinor?: string | number | bigint
        totalAmount?: number
      }
      const totalMinor = rowItem.totalMinor != null ? Number(rowItem.totalMinor) / 100 : 0
      return {
        key: String(rowItem.id ?? rowItem.equipmentId ?? index),
        name: String(rowItem.name ?? rowItem.equipment?.name ?? 'Add-on'),
        quantity: Number(rowItem.quantity ?? 1),
        lineTotal: totalMinor || Number(rowItem.totalAmount ?? 0)
      }
    })
}

export function resolveCheckoutAddonLines(input: {
  quoteAddonLines?: QuoteAddonLine[]
  addons: Record<string, number>
  equipment: BookableEquipment[]
  durationMinutes?: number
}): AddonSummaryLine[] {
  const fromQuote = addonLinesFromQuote(input.quoteAddonLines)
  if (fromQuote.length > 0) return fromQuote
  return addonLinesFromSelection(
    input.addons,
    input.equipment,
    input.durationMinutes ?? 60
  )
}
