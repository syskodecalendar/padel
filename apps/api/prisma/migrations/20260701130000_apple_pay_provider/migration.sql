-- Add Apple Pay as an online payment provider (hosted redirect via Eazy/MPGS).
ALTER TYPE "PaymentProvider" ADD VALUE IF NOT EXISTS 'APPLE_PAY';
