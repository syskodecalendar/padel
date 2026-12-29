import test from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/db.js";
import {
  RISK_CAPTURED_LIMIT,
  RISK_LOCK_MINUTES,
  assertBenefitGatewayNotRiskLocked,
  getBenefitGatewayRiskLock
} from "../src/payments/services/paymentRiskLockService.js";

async function cleanupRiskPayments(userId, prefix) {
  await prisma.payment.deleteMany({
    where: {
      userId,
      trackId: { startsWith: prefix }
    }
  });
}

test("getBenefitGatewayRiskLock is unlocked with fewer than 5 confirmed payments", async () => {
  const member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  if (!member) {
    assert.ok(true, "skipped: no member");
    return;
  }
  const prefix = `risk-under-${Date.now()}-`;
  await cleanupRiskPayments(member.id, prefix);
  try {
    const now = new Date();
    for (let i = 0; i < RISK_CAPTURED_LIMIT - 1; i += 1) {
      await prisma.payment.create({
        data: {
          userId: member.id,
          clubId: member.clubId,
          amount: 10,
          amountMinor: 1000n,
          currency: "BHD",
          currencyCode: "BHD",
          provider: "BENEFIT_GATEWAY",
          method: "BENEFIT_GATEWAY",
          status: "CONFIRMED",
          trackId: `${prefix}${i}`,
          providerRef: `${prefix}${i}`,
          paidAt: new Date(now.getTime() - i * 60_000),
          lifecycleStatus: "COMPLETED"
        }
      });
    }
    const status = await getBenefitGatewayRiskLock(member.id, { now });
    assert.equal(status.locked, false);
    assert.equal(status.lockedUntil, null);
  } finally {
    await cleanupRiskPayments(member.id, prefix);
  }
});

test("assertBenefitGatewayNotRiskLocked blocks after 5 recent CAPTURED payments", async () => {
  const member = await prisma.user.findFirst({ where: { role: "MEMBER" } });
  if (!member) {
    assert.ok(true, "skipped: no member");
    return;
  }
  const prefix = `risk-lock-${Date.now()}-`;
  await cleanupRiskPayments(member.id, prefix);
  try {
    const now = new Date();
    for (let i = 0; i < RISK_CAPTURED_LIMIT; i += 1) {
      await prisma.payment.create({
        data: {
          userId: member.id,
          clubId: member.clubId,
          amount: 10,
          amountMinor: 1000n,
          currency: "BHD",
          currencyCode: "BHD",
          provider: "BENEFIT_GATEWAY",
          method: "BENEFIT_GATEWAY",
          status: "CONFIRMED",
          trackId: `${prefix}${i}`,
          providerRef: `${prefix}${i}`,
          paidAt: new Date(now.getTime() - i * 30_000),
          lifecycleStatus: "COMPLETED"
        }
      });
    }

    const status = await getBenefitGatewayRiskLock(member.id, { now });
    assert.equal(status.locked, true);
    assert.ok(status.lockedUntil instanceof Date);
    const expectedMs = RISK_LOCK_MINUTES * 60 * 1000;
    const fifthPaidAt = new Date(now.getTime() - (RISK_CAPTURED_LIMIT - 1) * 30_000);
    assert.ok(Math.abs(status.lockedUntil.getTime() - (fifthPaidAt.getTime() + expectedMs)) < 2000);

    await assert.rejects(
      () => assertBenefitGatewayNotRiskLocked(member.id, { now }),
      (err) => err?.code === "PAYMENT_RISK_LOCKED" && err?.statusCode === 429
    );

    const afterLock = new Date(status.lockedUntil.getTime() + 1000);
    const unlocked = await getBenefitGatewayRiskLock(member.id, { now: afterLock });
    assert.equal(unlocked.locked, false);
    await assertBenefitGatewayNotRiskLocked(member.id, { now: afterLock });
  } finally {
    await cleanupRiskPayments(member.id, prefix);
  }
});
