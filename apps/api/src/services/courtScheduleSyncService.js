import { prisma } from "../db.js";
import { resolveClubCurrencyCode } from "./clubCurrencyService.js";

/**
 * Replace all operational slots and pricing templates for a court in one transaction.
 * @param {string} courtId
 * @param {{ slots: Array<{ dayOfWeek: number, startTime: string, endTime: string, isPeak?: boolean, capacity?: number }>, templates: Array<{ dayOfWeek: number, startLocalTime: string, endLocalTime: string, isActive?: boolean, isBlockedDefault?: boolean, blockReasonDefault?: string | null, priceMinor?: number }> }} payload
 */
export async function syncCourtSchedule(courtId, payload) {
  const court = await prisma.court.findUnique({ where: { id: courtId } });
  if (!court) return null;

  const currencyCode =
    court.currencyCode ?? (await resolveClubCurrencyCode(court.clubId));

  return prisma.$transaction(async (tx) => {
    await tx.courtSlot.deleteMany({ where: { courtId } });
    await tx.courtSlotTemplate.deleteMany({ where: { courtId } });

    if (payload.slots.length > 0) {
      await tx.courtSlot.createMany({
        data: payload.slots.map((slot) => ({
          courtId,
          dayOfWeek: slot.dayOfWeek,
          startTime: slot.startTime,
          endTime: slot.endTime,
          isPeak: Boolean(slot.isPeak),
          capacity: slot.capacity ?? 4
        }))
      });
    }

    if (payload.templates.length > 0) {
      await tx.courtSlotTemplate.createMany({
        data: payload.templates.map((template) => ({
          courtId,
          dayOfWeek: template.dayOfWeek,
          startLocalTime: template.startLocalTime,
          endLocalTime: template.endLocalTime,
          isActive: template.isActive ?? true,
          isBlockedDefault: Boolean(template.isBlockedDefault),
          blockReasonDefault: template.blockReasonDefault ?? null,
          priceMinor: BigInt(Math.round(Number(template.priceMinor ?? 0))),
          currencyCode
        }))
      });
    }

    const [slots, templates] = await Promise.all([
      tx.courtSlot.findMany({
        where: { courtId },
        orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }]
      }),
      tx.courtSlotTemplate.findMany({
        where: { courtId },
        orderBy: [{ dayOfWeek: "asc" }, { startLocalTime: "asc" }]
      })
    ]);

    return {
      slotCount: slots.length,
      templateCount: templates.length,
      slots,
      templates
    };
  });
}
