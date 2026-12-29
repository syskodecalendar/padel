import test from "node:test";
import assert from "node:assert/strict";
import {
  assertPaymentMethodAllowedForClub,
  getPaymentOptionsForClub
} from "../src/services/bookingPolicyService.js";
import { prisma } from "../src/db.js";

async function snapshotPaymentFlags(settings) {
  return {
    paymentCashOnArrivalEnabled: settings.paymentCashOnArrivalEnabled,
    paymentBenefitGatewayEnabled: settings.paymentBenefitGatewayEnabled,
    paymentBenefitPayEnabled: settings.paymentBenefitPayEnabled,
    paymentEazyGatewayEnabled: settings.paymentEazyGatewayEnabled,
    paymentApplePayEnabled: settings.paymentApplePayEnabled
  };
}

test("assertPaymentMethodAllowedForClub rejects online when all online toggles off", async () => {
  const settings = await prisma.clubSettings.findFirst();
  if (!settings) {
    assert.ok(true, "skipped: no club settings");
    return;
  }

  const previous = await snapshotPaymentFlags(settings);
  await prisma.clubSettings.update({
    where: { id: settings.id },
    data: {
      paymentCashOnArrivalEnabled: true,
      paymentBenefitGatewayEnabled: false,
      paymentBenefitPayEnabled: false,
      paymentEazyGatewayEnabled: false,
      paymentApplePayEnabled: false
    }
  });

  try {
    await assert.doesNotReject(() =>
      assertPaymentMethodAllowedForClub(settings.clubId, "CASH_ON_ARRIVAL")
    );
    await assert.rejects(
      () => assertPaymentMethodAllowedForClub(settings.clubId, "ONLINE"),
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.equal(err.code, "PAYMENT_PROVIDER_DISABLED");
        return true;
      }
    );
    const options = await getPaymentOptionsForClub(settings.clubId);
    assert.equal(options.CASH_ON_ARRIVAL, true);
    assert.equal(options.BENEFIT_GATEWAY, false);
  } finally {
    await prisma.clubSettings.update({
      where: { id: settings.id },
      data: previous
    });
  }
});

test("assertPaymentMethodAllowedForClub rejects cash when cash toggle off", async () => {
  const settings = await prisma.clubSettings.findFirst();
  if (!settings) {
    assert.ok(true, "skipped: no club settings");
    return;
  }

  const previous = await snapshotPaymentFlags(settings);
  await prisma.clubSettings.update({
    where: { id: settings.id },
    data: {
      paymentCashOnArrivalEnabled: false,
      paymentBenefitGatewayEnabled: true,
      paymentBenefitPayEnabled: true,
      paymentEazyGatewayEnabled: true,
      paymentApplePayEnabled: true
    }
  });

  try {
    await assert.rejects(
      () => assertPaymentMethodAllowedForClub(settings.clubId, "CASH_ON_ARRIVAL"),
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.equal(err.code, "PAYMENT_METHOD_DISABLED");
        return true;
      }
    );
    await assert.doesNotReject(() =>
      assertPaymentMethodAllowedForClub(settings.clubId, "ONLINE", "BENEFIT_GATEWAY")
    );
  } finally {
    await prisma.clubSettings.update({
      where: { id: settings.id },
      data: previous
    });
  }
});

test("assertPaymentMethodAllowedForClub rejects disabled specific provider", async () => {
  const settings = await prisma.clubSettings.findFirst();
  if (!settings) {
    assert.ok(true, "skipped: no club settings");
    return;
  }

  const previous = await snapshotPaymentFlags(settings);
  await prisma.clubSettings.update({
    where: { id: settings.id },
    data: {
      paymentCashOnArrivalEnabled: true,
      paymentBenefitGatewayEnabled: false,
      paymentBenefitPayEnabled: true,
      paymentEazyGatewayEnabled: true,
      paymentApplePayEnabled: true
    }
  });

  try {
    await assert.rejects(
      () => assertPaymentMethodAllowedForClub(settings.clubId, "ONLINE", "BENEFIT_GATEWAY"),
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.equal(err.code, "PAYMENT_PROVIDER_DISABLED");
        return true;
      }
    );
    await assert.doesNotReject(() =>
      assertPaymentMethodAllowedForClub(settings.clubId, "ONLINE", "BENEFIT_PAY")
    );
  } finally {
    await prisma.clubSettings.update({
      where: { id: settings.id },
      data: previous
    });
  }
});
