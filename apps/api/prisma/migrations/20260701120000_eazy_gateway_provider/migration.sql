-- Add Eazy MPGS hosted checkout provider
ALTER TYPE "PaymentProvider" ADD VALUE IF NOT EXISTS 'EAZY_GATEWAY';
