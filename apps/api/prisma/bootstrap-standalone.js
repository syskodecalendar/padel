export async function bootstrapStandalone() {
  const { prisma } = await import("../src/db.js");
  const clubs = await prisma.club.findMany({ take: 2, include: { settings: true } });
  if (clubs.length > 1) throw new Error("This staging bootstrap expects a new single-club database.");
  const existing = clubs[0];
  if (existing?.settings?.metadata?.standaloneBootstrapComplete === true) {
    process.env.DEFAULT_CLUB_ID = existing.id;
    return existing;
  }
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length < 16 ||
      /REPLACE_|YOUR_/i.test(password)) {
    throw new Error("For first startup, set BOOTSTRAP_ADMIN_EMAIL and a unique BOOTSTRAP_ADMIN_PASSWORD (16+ characters).");
  }
  // A partially interrupted seed can be retried before the service starts.
  // Existing customer data must never be overwritten by this bootstrap.
  if (await prisma.user.count({ where: { NOT: { email } } }) > 0 || await prisma.booking.count() > 0) {
    throw new Error("Refusing to bootstrap a database containing existing users or bookings.");
  }
  const { PRIMARY_ADMIN } = await import("./seed-data.js");
  PRIMARY_ADMIN.email = email;
  PRIMARY_ADMIN.password = password;
  PRIMARY_ADMIN.fullName = process.env.BOOTSTRAP_ADMIN_NAME || "Staging Administrator";
  PRIMARY_ADMIN.permissions = {
    ...PRIMARY_ADMIN.permissions,
    scopes: ["reports_financial", "reports_export", "reports_audit"]
  };
  const { seedIndoorCourts } = await import("./scripts/seed-indoor-courts.js");
  const { seedEquipmentAddons } = await import("./scripts/seed-equipment-addons.js");
  const { seedAboutFacilities } = await import("./scripts/seed-about-facilities.js");
  const { club } = await seedIndoorCourts(prisma);
  process.env.DEFAULT_CLUB_ID = club.id;
  await seedEquipmentAddons(prisma, { clubId: club.id });
  await seedAboutFacilities(prisma, { clubId: club.id });
  const settings = await prisma.clubSettings.findUnique({ where: { clubId: club.id } });
  await prisma.clubSettings.update({ where: { clubId: club.id }, data: {
    metadata: { ...settings.metadata, bookingsOpen: true, standaloneBootstrapComplete: true },
    paymentCashOnArrivalEnabled: true, paymentBenefitGatewayEnabled: false,
    paymentBenefitPayEnabled: false, paymentEazyGatewayEnabled: false, paymentApplePayEnabled: false
  } });
  console.log("Independent staging club initialized. No shared demo passwords or customer accounts were created.");
  return club;
}
