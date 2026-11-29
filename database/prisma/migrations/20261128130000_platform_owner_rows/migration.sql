-- The platform owner belongs to no client: their roles, audit trail and
-- notifications are stored with client_id NULL (only these tables allow it).
ALTER TABLE "user_roles" ALTER COLUMN "client_id" DROP NOT NULL;
ALTER TABLE "audit_logs" ALTER COLUMN "client_id" DROP NOT NULL;
ALTER TABLE "notifications" ALTER COLUMN "client_id" DROP NOT NULL;
ALTER TABLE "notification_deliveries" ALTER COLUMN "client_id" DROP NOT NULL;
ALTER TABLE "notification_preferences" ALTER COLUMN "client_id" DROP NOT NULL;
ALTER TABLE "web_push_subscriptions" ALTER COLUMN "client_id" DROP NOT NULL;
