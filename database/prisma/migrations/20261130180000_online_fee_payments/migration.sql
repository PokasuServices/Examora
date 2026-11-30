-- AlterTable
ALTER TABLE "fee_settings" ADD COLUMN     "online_any_amount" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "online_provider" TEXT NOT NULL DEFAULT 'OFF',
ADD COLUMN     "razorpay_key_id" TEXT,
ADD COLUMN     "razorpay_key_secret" TEXT,
ADD COLUMN     "razorpay_webhook_secret" TEXT;

-- CreateTable
CREATE TABLE "fee_online_payments" (
    "client_id" UUID NOT NULL DEFAULT (current_setting('app.client_id'::text))::uuid,
    "institute_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "student_fee_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "payer_id" UUID,
    "amount" INTEGER NOT NULL,
    "provider" TEXT NOT NULL,
    "gateway_order_id" TEXT NOT NULL,
    "gateway_payment_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'CREATED',
    "failure_reason" TEXT,
    "fee_payment_id" UUID,
    "excess" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_at" TIMESTAMP(3),

    CONSTRAINT "fee_online_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "fee_online_payments_gateway_order_id_key" ON "fee_online_payments"("gateway_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "fee_online_payments_fee_payment_id_key" ON "fee_online_payments"("fee_payment_id");

-- CreateIndex
CREATE INDEX "fee_online_payments_client_id_idx" ON "fee_online_payments"("client_id");

-- CreateIndex
CREATE INDEX "fee_online_payments_student_fee_id_idx" ON "fee_online_payments"("student_fee_id");

-- CreateIndex
CREATE INDEX "fee_online_payments_institute_id_created_at_idx" ON "fee_online_payments"("institute_id", "created_at");

-- AddForeignKey
ALTER TABLE "fee_online_payments" ADD CONSTRAINT "fee_online_payments_institute_id_fkey" FOREIGN KEY ("institute_id") REFERENCES "institutes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_online_payments" ADD CONSTRAINT "fee_online_payments_student_fee_id_fkey" FOREIGN KEY ("student_fee_id") REFERENCES "student_fees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_online_payments" ADD CONSTRAINT "fee_online_payments_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_online_payments" ADD CONSTRAINT "fee_online_payments_payer_id_fkey" FOREIGN KEY ("payer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_online_payments" ADD CONSTRAINT "fee_online_payments_fee_payment_id_fkey" FOREIGN KEY ("fee_payment_id") REFERENCES "fee_payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

