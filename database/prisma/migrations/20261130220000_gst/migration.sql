-- AlterTable
ALTER TABLE "fee_payments" ADD COLUMN     "gst" JSONB;

-- AlterTable
ALTER TABLE "fee_settings" ADD COLUMN     "gst_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "gst_legal_name" TEXT,
ADD COLUMN     "gst_rate" INTEGER NOT NULL DEFAULT 18,
ADD COLUMN     "gst_sac" TEXT NOT NULL DEFAULT '999293';

-- AlterTable
ALTER TABLE "institutes" ADD COLUMN     "gstin" TEXT,
ADD COLUMN     "receipt_prefix" TEXT;

