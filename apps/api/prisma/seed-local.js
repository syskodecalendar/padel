import "dotenv/config";
import { readFileSync, writeFileSync } from "node:fs";
import { verifyLocalIsolation } from "../src/middleware/localIsolation.js";
if (process.env.LOCAL_ISOLATED !== "true") throw new Error("Local seed requires LOCAL_ISOLATED=true.");
verifyLocalIsolation();
const { prisma } = await import("../src/db.js");
try {
  // The legacy seed resets records. Only use it on this new, empty local DB.
  if (await prisma.club.count() === 0) {
    const { spawnSync } = await import("node:child_process");
    const result = spawnSync(process.execPath, ["prisma/seed.js"], { stdio: "inherit" });
    if (result.status !== 0) throw new Error("Local seed failed.");
  }
  const club = await prisma.club.findFirst({ orderBy: { createdAt: "asc" } });
  process.env.DEFAULT_CLUB_ID = club.id;
  const envFile = new URL("../.env", import.meta.url);
  const env = readFileSync(envFile, "utf8");
  writeFileSync(envFile, env.replace(/^DEFAULT_CLUB_ID=.*$/m, `DEFAULT_CLUB_ID=${club.id}`), { mode: 0o600 });
  const settings = await prisma.clubSettings.findUnique({ where: { clubId: club.id } });
  // Use synthetic data only, and allow local booking tests without a live gateway.
  if (settings.metadata?.localConfigured !== true) {
    await prisma.clubSettings.update({ where: { clubId: club.id }, data: {
      metadata: { ...settings.metadata, bookingsOpen: true, emailNotifications: false, localConfigured: true },
      paymentCashOnArrivalEnabled: true, paymentBenefitGatewayEnabled: false,
      paymentBenefitPayEnabled: false, paymentEazyGatewayEnabled: false, paymentApplePayEnabled: false
    } });
  }
  const { registerMember } = await import("../src/services/authService.js");
  const email = "member@padelclub.local";
  if (!await prisma.user.findUnique({ where: { email } })) {
    await registerMember({ email, password: "Member@12345", fullName: "Local Test Member" });
  }
  console.log("Local member: member@padelclub.local / Member@12345");
  console.log("Local admin: admin@padelclub.local / Admin@123");
} finally { await prisma.$disconnect(); }
