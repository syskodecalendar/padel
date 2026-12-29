import { createRouter } from "../createRouter.js";
import { settingsWriteSchema } from "@padel/shared-types";
import { prisma } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { writeAuditLog } from "../services/auditService.js";
import { HttpError } from "../errors/httpError.js";
import { parseOrThrow } from "../utils/parseRequest.js";
import {
  defaultPaymentOptions,
  hasAnyPaymentOptionEnabled,
  paymentOptionsFromSettings,
  resolvePaymentOptionFlags
} from "../payments/config/paymentOptions.js";
import {
  isBenefitGatewayEnabled
} from "../payments/config/benefitGatewayConfig.js";
import {
  isBenefitPayEnabled
} from "../payments/config/benefitPayConfig.js";
import {
  isEazyApplePayEnabled,
  isEazyGatewayEnabled
} from "../payments/config/eazyGatewayConfig.js";

const router = createRouter();

function getClubId(req) {
  return req.user?.clubId ?? process.env.DEFAULT_CLUB_ID ?? null;
}

function resolvePublicClubId() {
  return process.env.DEFAULT_CLUB_ID ?? null;
}

const PAYMENT_OPTION_SELECT = {
  metadata: true,
  paymentCashOnArrivalEnabled: true,
  paymentBenefitGatewayEnabled: true,
  paymentBenefitPayEnabled: true,
  paymentEazyGatewayEnabled: true,
  paymentApplePayEnabled: true
};

router.get("/public", async (_req, res) => {
  const clubId = resolvePublicClubId();
  if (!clubId) {
    return res.json({
      websiteLanguage: "en",
      bookingsOpen: false,
      paymentOptions: defaultPaymentOptions()
    });
  }
  const settings = await prisma.clubSettings.findUnique({
    where: { clubId },
    select: PAYMENT_OPTION_SELECT
  });
  const websiteLanguage = settings?.metadata?.websiteLanguage ?? "en";
  const bookingsOpen = settings?.metadata?.bookingsOpen === true;
  res.json({
    websiteLanguage,
    bookingsOpen,
    paymentOptions: paymentOptionsFromSettings(settings)
  });
});

router.get("/payment-capabilities", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const clubId = getClubId(req);
  if (!clubId) throw HttpError.badRequest("Club context missing", "CLUB_CONTEXT_MISSING");
  const settings = await prisma.clubSettings.findUnique({
    where: { clubId },
    select: PAYMENT_OPTION_SELECT
  });
  const options = paymentOptionsFromSettings(settings);
  res.json({
    providers: [
      {
        id: "CASH_ON_ARRIVAL",
        label: "Cash on arrival",
        credentialsConfigured: true,
        clubEnabled: options.CASH_ON_ARRIVAL
      },
      {
        id: "BENEFIT_GATEWAY",
        label: "Benefit (Debit Card)",
        credentialsConfigured: isBenefitGatewayEnabled(),
        clubEnabled: options.BENEFIT_GATEWAY
      },
      {
        id: "BENEFIT_PAY",
        label: "BenefitPay",
        credentialsConfigured: isBenefitPayEnabled(),
        clubEnabled: options.BENEFIT_PAY
      },
      {
        id: "EAZY_GATEWAY",
        label: "Credit Card (Visa/Mastercard)",
        credentialsConfigured: isEazyGatewayEnabled(),
        clubEnabled: options.EAZY_GATEWAY
      },
      {
        id: "APPLE_PAY",
        label: "Apple Pay",
        credentialsConfigured: isEazyApplePayEnabled(),
        clubEnabled: options.APPLE_PAY
      }
    ]
  });
});

router.get("/", requireAuth, async (req, res) => {
  const clubId = getClubId(req);
  if (!clubId) return res.status(400).json({ error: "Club context missing" });
  const settings = await prisma.clubSettings.findUnique({
    where: { clubId }
  });
  res.json(settings ?? null);
});

router.put("/", requireRole(["CLUB_ADMIN"]), async (req, res) => {
  const clubId = getClubId(req);
  if (!clubId) throw HttpError.badRequest("Club context missing", "CLUB_CONTEXT_MISSING");
  const body = parseOrThrow(settingsWriteSchema, req.body ?? {});
  const before = await prisma.clubSettings.findUnique({ where: { clubId } });
  const paymentFlags = resolvePaymentOptionFlags(body, before);
  if (!hasAnyPaymentOptionEnabled(paymentFlags)) {
    throw HttpError.badRequest(
      "At least one payment method must be enabled",
      "PAYMENT_OPTIONS_REQUIRED"
    );
  }
  const payload = {
    timezone: body.timezone ?? before?.timezone ?? "Asia/Bahrain",
    currencyCode: body.currencyCode ?? before?.currencyCode ?? "USD",
    leadTimeMinutes: Number(body.leadTimeMinutes ?? before?.leadTimeMinutes ?? 120),
    cancellationCutoffMinutes: Number(body.cancellationCutoffMinutes ?? before?.cancellationCutoffMinutes ?? 0),
    maxActiveBookingsPerMember: Number(body.maxActiveBookingsPerMember ?? before?.maxActiveBookingsPerMember ?? 0),
    autoConfirmBookings: Boolean(body.autoConfirmBookings ?? before?.autoConfirmBookings ?? true),
    ...paymentFlags,
    metadata: {
      clubName: body.clubName ?? before?.metadata?.clubName ?? "",
      address: body.address ?? before?.metadata?.address ?? "",
      phone: body.phone ?? before?.metadata?.phone ?? "",
      email: body.email ?? before?.metadata?.email ?? "",
      website: body.website ?? before?.metadata?.website ?? "",
      websiteLanguage: body.websiteLanguage ?? before?.metadata?.websiteLanguage ?? "en",
      bookingsOpen: Boolean(body.bookingsOpen ?? before?.metadata?.bookingsOpen ?? false),
      emailNotifications: Boolean(body.emailNotifications ?? before?.metadata?.emailNotifications ?? false),
      smsNotifications: Boolean(body.smsNotifications ?? before?.metadata?.smsNotifications ?? false),
      overdueReminders: Boolean(body.overdueReminders ?? before?.metadata?.overdueReminders ?? false)
    }
  };

  const settings = await prisma.clubSettings.upsert({
    where: { clubId },
    create: { clubId, ...payload },
    update: payload
  });

  const clubName = payload.metadata?.clubName;
  if (typeof clubName === "string" && clubName.trim()) {
    await prisma.club.update({
      where: { id: clubId },
      data: { name: clubName.trim() }
    });
  }

  if (before) {
    await prisma.clubSettingsHistory.create({
      data: {
        clubSettingsId: settings.id,
        changedByUserId: req.user.id,
        before,
        after: settings
      }
    });
  }

  await writeAuditLog({
    userId: req.user.id,
    action: "UPDATE",
    entityType: "ClubSettings",
    entityId: settings.id
  });

  res.json(settings);
});

export default router;
