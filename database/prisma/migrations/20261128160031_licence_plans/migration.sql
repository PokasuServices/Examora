-- AlterTable
ALTER TABLE "clients" ADD COLUMN     "contact_email" TEXT,
ADD COLUMN     "contact_name" TEXT,
ADD COLUMN     "contact_phone" TEXT,
ADD COLUMN     "extra_modules" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "licence_ends_at" TIMESTAMP(3),
ADD COLUMN     "licence_starts_at" TIMESTAMP(3),
ADD COLUMN     "max_institutes" INTEGER,
ADD COLUMN     "max_staff_per_institute" INTEGER,
ADD COLUMN     "max_students_per_institute" INTEGER,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "plan_id" UUID,
ADD COLUMN     "status_reason" TEXT;

-- CreateTable
CREATE TABLE "plans" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price_monthly" INTEGER,
    "max_institutes" INTEGER,
    "max_staff_per_institute" INTEGER,
    "max_students_per_institute" INTEGER,
    "modules" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "plans_code_key" ON "plans"("code");

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Starter plans (fixed ids so seeds and tests can refer to them). Limits: NULL = no limit.
INSERT INTO "plans" ("id", "code", "name", "description", "price_monthly", "max_institutes", "max_staff_per_institute", "max_students_per_institute", "modules", "updated_at") VALUES
  ('e0a00000-0000-4000-8000-000000000201', 'starter', 'Starter', 'One institute getting started', 4999, 1, 5, 150, ARRAY['practice','assignments'], CURRENT_TIMESTAMP),
  ('e0a00000-0000-4000-8000-000000000202', 'growth', 'Growth', 'A few franchisees with the full teaching toolkit', 14999, 5, 15, 500, ARRAY['practice','assignments','community','colleges','reports'], CURRENT_TIMESTAMP),
  ('e0a00000-0000-4000-8000-000000000203', 'enterprise', 'Enterprise', 'Unlimited franchisees and every module', 39999, NULL, NULL, NULL, ARRAY['practice','assignments','community','colleges','commerce','reports','fees','ptm','parents'], CURRENT_TIMESTAMP);

-- Existing clients keep everything they had.
UPDATE "clients" SET "plan_id" = 'e0a00000-0000-4000-8000-000000000203', "licence_starts_at" = "created_at" WHERE "plan_id" IS NULL;
