-- CreateEnum
CREATE TYPE "PaymentLifecycleStatus" AS ENUM ('CREATED', 'INITIATED', 'REDIRECTED', 'CAPTURED', 'VERIFIED', 'FAILED');

-- CreateEnum
CREATE TYPE "PaymentLogDirection" AS ENUM ('REQUEST', 'RESPONSE', 'CALLBACK', 'ERROR', 'INQUIRY');

-- CreateEnum
CREATE TYPE "PaymentGatewayEventType" AS ENUM ('CREATED', 'INITIATED', 'REDIRECTED', 'CAPTURED', 'FAILED', 'CANCELLED', 'ERROR', 'VERIFIED', 'DUPLICATE_CALLBACK');

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "merchantOrderId" TEXT,
ADD COLUMN     "trackId" TEXT,
ADD COLUMN     "gatewayTransactionId" TEXT,
ADD COLUMN     "gatewayPaymentId" TEXT,
ADD COLUMN     "referenceId" TEXT,
ADD COLUMN     "gateway" TEXT,
ADD COLUMN     "lifecycleStatus" "PaymentLifecycleStatus";

-- CreateIndex
CREATE UNIQUE INDEX "Payment_trackId_key" ON "Payment"("trackId");

-- CreateIndex
CREATE INDEX "Payment_merchantOrderId_idx" ON "Payment"("merchantOrderId");

-- CreateTable
CREATE TABLE "PaymentLog" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "direction" "PaymentLogDirection" NOT NULL,
    "payloadJson" JSONB NOT NULL,
    "correlationId" TEXT,
    "ipAddress" TEXT,
    "latencyMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentEvent" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "eventType" "PaymentGatewayEventType" NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PaymentLog_paymentId_createdAt_idx" ON "PaymentLog"("paymentId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentEvent_paymentId_createdAt_idx" ON "PaymentEvent"("paymentId", "createdAt");

-- AddForeignKey
ALTER TABLE "PaymentLog" ADD CONSTRAINT "PaymentLog_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentEvent" ADD CONSTRAINT "PaymentEvent_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
