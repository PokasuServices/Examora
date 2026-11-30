-- AlterTable
ALTER TABLE "clients" ADD COLUMN     "max_messages_per_month" INTEGER;

-- AlterTable
ALTER TABLE "plans" ADD COLUMN     "max_messages_per_month" INTEGER;

-- CreateTable
CREATE TABLE "messaging_settings" (
    "client_id" UUID NOT NULL DEFAULT (current_setting('app.client_id'::text))::uuid,
    "channel" TEXT NOT NULL DEFAULT 'SMS',
    "parent_topics" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "student_topics" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "messaging_settings_pkey" PRIMARY KEY ("client_id")
);


-- Enterprise includes SMS & WhatsApp with 5,000 messages a month; Growth gets an
-- allowance of 1,000 for when it is added on.
UPDATE "plans" SET "modules" = array_append("modules", 'messaging'), "max_messages_per_month" = 5000
  WHERE "code" = 'enterprise' AND NOT ('messaging' = ANY("modules"));
UPDATE "plans" SET "max_messages_per_month" = 1000 WHERE "code" = 'growth' AND "max_messages_per_month" IS NULL;
