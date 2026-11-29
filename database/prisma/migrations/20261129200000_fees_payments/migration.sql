-- CreateTable
CREATE TABLE "fee_plans" (
    "client_id" UUID NOT NULL DEFAULT (current_setting('app.client_id'::text))::uuid,
    "institute_id" UUID,
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "items" JSONB NOT NULL DEFAULT '[]',
    "instalments" JSONB NOT NULL DEFAULT '[]',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fee_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_fees" (
    "client_id" UUID NOT NULL DEFAULT (current_setting('app.client_id'::text))::uuid,
    "institute_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "plan_id" UUID,
    "cohort_id" UUID,
    "title" TEXT NOT NULL,
    "items" JSONB NOT NULL DEFAULT '[]',
    "gross" INTEGER NOT NULL,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "discount_reason" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "start_date" DATE NOT NULL,
    "custom_fields" JSONB NOT NULL DEFAULT '{}',
    "notes" TEXT,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_fees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_instalments" (
    "client_id" UUID NOT NULL DEFAULT (current_setting('app.client_id'::text))::uuid,
    "id" UUID NOT NULL,
    "student_fee_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "due_date" DATE NOT NULL,
    "last_reminded_at" TIMESTAMP(3),

    CONSTRAINT "fee_instalments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_payments" (
    "client_id" UUID NOT NULL DEFAULT (current_setting('app.client_id'::text))::uuid,
    "institute_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "student_fee_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "receipt_no" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "mode" TEXT NOT NULL,
    "reference" TEXT,
    "paid_on" DATE NOT NULL,
    "notes" TEXT,
    "custom_fields" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'PAID',
    "recorded_by_id" UUID,
    "voided_by_id" UUID,
    "voided_at" TIMESTAMP(3),
    "void_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fee_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_receipt_counters" (
    "client_id" UUID NOT NULL DEFAULT (current_setting('app.client_id'::text))::uuid,
    "institute_id" UUID NOT NULL,
    "year" TEXT NOT NULL,
    "last" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "fee_receipt_counters_pkey" PRIMARY KEY ("institute_id","year")
);

-- CreateTable
CREATE TABLE "fee_custom_fields" (
    "client_id" UUID NOT NULL DEFAULT (current_setting('app.client_id'::text))::uuid,
    "id" UUID NOT NULL,
    "applies_to" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'TEXT',
    "options" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "required" BOOLEAN NOT NULL DEFAULT false,
    "on_receipt" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fee_custom_fields_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fee_settings" (
    "client_id" UUID NOT NULL DEFAULT (current_setting('app.client_id'::text))::uuid,
    "auto_reminders" BOOLEAN NOT NULL DEFAULT true,
    "remind_days_before" INTEGER NOT NULL DEFAULT 3,
    "overdue_every_days" INTEGER NOT NULL DEFAULT 7,
    "receipt_note" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fee_settings_pkey" PRIMARY KEY ("client_id")
);

-- CreateIndex
CREATE INDEX "fee_plans_client_id_idx" ON "fee_plans"("client_id");

-- CreateIndex
CREATE INDEX "student_fees_client_id_idx" ON "student_fees"("client_id");

-- CreateIndex
CREATE INDEX "student_fees_institute_id_status_idx" ON "student_fees"("institute_id", "status");

-- CreateIndex
CREATE INDEX "student_fees_student_id_idx" ON "student_fees"("student_id");

-- CreateIndex
CREATE INDEX "fee_instalments_client_id_idx" ON "fee_instalments"("client_id");

-- CreateIndex
CREATE INDEX "fee_instalments_due_date_idx" ON "fee_instalments"("due_date");

-- CreateIndex
CREATE UNIQUE INDEX "fee_instalments_student_fee_id_seq_key" ON "fee_instalments"("student_fee_id", "seq");

-- CreateIndex
CREATE INDEX "fee_payments_institute_id_paid_on_idx" ON "fee_payments"("institute_id", "paid_on");

-- CreateIndex
CREATE INDEX "fee_payments_student_fee_id_idx" ON "fee_payments"("student_fee_id");

-- CreateIndex
CREATE UNIQUE INDEX "fee_payments_client_id_receipt_no_key" ON "fee_payments"("client_id", "receipt_no");

-- CreateIndex
CREATE INDEX "fee_receipt_counters_client_id_idx" ON "fee_receipt_counters"("client_id");

-- CreateIndex
CREATE INDEX "fee_custom_fields_client_id_idx" ON "fee_custom_fields"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "fee_custom_fields_client_id_applies_to_key_key" ON "fee_custom_fields"("client_id", "applies_to", "key");

-- AddForeignKey
ALTER TABLE "fee_plans" ADD CONSTRAINT "fee_plans_institute_id_fkey" FOREIGN KEY ("institute_id") REFERENCES "institutes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_fees" ADD CONSTRAINT "student_fees_institute_id_fkey" FOREIGN KEY ("institute_id") REFERENCES "institutes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_fees" ADD CONSTRAINT "student_fees_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_fees" ADD CONSTRAINT "student_fees_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "fee_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_fees" ADD CONSTRAINT "student_fees_cohort_id_fkey" FOREIGN KEY ("cohort_id") REFERENCES "cohorts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_fees" ADD CONSTRAINT "student_fees_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_instalments" ADD CONSTRAINT "fee_instalments_student_fee_id_fkey" FOREIGN KEY ("student_fee_id") REFERENCES "student_fees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_payments" ADD CONSTRAINT "fee_payments_institute_id_fkey" FOREIGN KEY ("institute_id") REFERENCES "institutes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_payments" ADD CONSTRAINT "fee_payments_student_fee_id_fkey" FOREIGN KEY ("student_fee_id") REFERENCES "student_fees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_payments" ADD CONSTRAINT "fee_payments_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_payments" ADD CONSTRAINT "fee_payments_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_payments" ADD CONSTRAINT "fee_payments_voided_by_id_fkey" FOREIGN KEY ("voided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fee_receipt_counters" ADD CONSTRAINT "fee_receipt_counters_institute_id_fkey" FOREIGN KEY ("institute_id") REFERENCES "institutes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

