import { prisma } from "../../db.js";
import { HttpError } from "../../errors/httpError.js";

export const RISK_CAPTURED_LIMIT = 5;
export const RISK_LOCK_MINUTES = 15;

function successTime(payment) {
  return payment.paidAt ?? payment.updatedAt ?? payment.createdAt;
}

/**
 * After 5 CONFIRMED BENEFIT_GATEWAY payments for a user, lock further Benefit debit
 * inits until (time of 5th-most-recent success + 15 minutes).
 *
 * @param {string | null | undefined} userId
 * @param {{ now?: Date }} [opts]
 * @returns {Promise<{ locked: boolean, lockedUntil: Date | null, confirmedCount: number }>}
 */
export async function getBenefitGatewayRiskLock(userId, opts = {}) {
  if (!userId) {
    return { locked: false, lockedUntil: null, confirmedCount: 0 };
  }
  const now = opts.now ?? new Date();
  const recent = await prisma.payment.findMany({
    where: {
      userId,
      provider: "BENEFIT_GATEWAY",
      status: "CONFIRMED"
    },
    orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
    take: RISK_CAPTURED_LIMIT,
    select: { id: true, paidAt: true, updatedAt: true, createdAt: true }
  });

  if (recent.length < RISK_CAPTURED_LIMIT) {
    return { locked: false, lockedUntil: null, confirmedCount: recent.length };
  }

  const fifthMostRecent = recent[RISK_CAPTURED_LIMIT - 1];
  const fifthAt = successTime(fifthMostRecent);
  const lockedUntil = new Date(fifthAt.getTime() + RISK_LOCK_MINUTES * 60 * 1000);
  if (now.getTime() < lockedUntil.getTime()) {
    return { locked: true, lockedUntil, confirmedCount: recent.length };
  }
  return { locked: false, lockedUntil: null, confirmedCount: recent.length };
}

/**
 * @param {string | null | undefined} userId
 * @param {{ now?: Date }} [opts]
 */
export async function assertBenefitGatewayNotRiskLocked(userId, opts = {}) {
  const status = await getBenefitGatewayRiskLock(userId, opts);
  if (!status.locked || !status.lockedUntil) return status;

  const now = opts.now ?? new Date();
  const retryAfterSeconds = Math.max(1, Math.ceil((status.lockedUntil.getTime() - now.getTime()) / 1000));
  throw new HttpError(
    429,
    `Too many successful Benefit debit payments. Try again after ${status.lockedUntil.toISOString()}.`,
    "PAYMENT_RISK_LOCKED",
    {
      lockedUntil: status.lockedUntil.toISOString(),
      retryAfterSeconds
    }
  );
}
