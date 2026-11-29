-- Licensing phase 1: clients and institutes. Every existing row moves into
-- the demo client and its head office.
-- CreateEnum
CREATE TYPE "client_status" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateTable
CREATE TABLE "clients" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "status" "client_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "institutes" (
    "id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "city" TEXT,
    "is_main" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "institutes_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "institutes" ADD CONSTRAINT "institutes_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "clients" ("id", "name", "slug", "status", "updated_at")
VALUES ('e0a00000-0000-4000-8000-000000000001', 'Examora Demo Academy', 'demo', 'ACTIVE', CURRENT_TIMESTAMP);
INSERT INTO "institutes" ("id", "client_id", "name", "code", "city", "is_main", "updated_at")
VALUES ('e0a00000-0000-4000-8000-000000000101', 'e0a00000-0000-4000-8000-000000000001', 'Head office', 'head-office', 'Pune', true, CURRENT_TIMESTAMP);


-- AlterEnum
ALTER TYPE "role_name" ADD VALUE 'PLATFORM_OWNER';

-- DropIndex
DROP INDEX "categories_slug_key";

-- DropIndex
DROP INDEX "courses_slug_key";

-- DropIndex
DROP INDEX "quizzes_slug_key";

-- DropIndex
DROP INDEX "assignments_slug_key";

-- DropIndex
DROP INDEX "forum_categories_slug_key";

-- DropIndex
DROP INDEX "coupons_code_key";

-- DropIndex
DROP INDEX "notification_templates_event_type_channel_key";

-- DropIndex
DROP INDEX "recommendation_feature_flags_type_key";

-- DropIndex
DROP INDEX "cms_pages_slug_key";

-- DropIndex
DROP INDEX "daily_quizzes_date_scope_key";

-- DropIndex
DROP INDEX "colleges_slug_key";

-- DropIndex
DROP INDEX "webinars_slug_key";

-- AlterTable
ALTER TABLE "users" ADD COLUMN "client_id" UUID DEFAULT 'e0a00000-0000-4000-8000-000000000001',
ADD COLUMN     "institute_id" UUID;

-- AlterTable
ALTER TABLE "user_roles" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "consent_records" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "audit_logs" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "categories" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "courses" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "subjects" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "topics" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "modules" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "lessons" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "lesson_progress" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "questions" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "question_options" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "quizzes" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "quiz_sections" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "quiz_questions" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "quiz_attempts" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "quiz_attempt_answers" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "assignment_templates" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "assignments" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "rubric_criteria" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "assignment_submissions" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "submission_files" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "assignment_reviews" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "rubric_scores" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "assignment_comments" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "mentor_profiles" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "mentor_assignments" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "mentor_notes" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "mentor_tasks" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "mentor_feedback" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "mentor_meetings" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "community_profiles" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "reputation_events" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "forum_categories" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "forum_boards" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "threads" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "replies" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "community_likes" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "community_bookmarks" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "thread_follows" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "community_reports" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "community_attachments" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "enrollments" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "coupons" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "orders" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "payments" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "invoices" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "refunds" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "notification_templates" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "notification_preferences" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "notification_deliveries" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "web_push_subscriptions" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "scheduled_reports" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "recommendation_feature_flags" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "cms_assets" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "cms_asset_usages" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "cms_pages" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "cms_faq_items" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "cms_announcements" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "cms_banners" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "cms_content_versions" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "xp_events" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "topic_ratings" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "past_paper_stats" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "practice_categories" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "question_reports" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "question_doubts" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "doubt_claps" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "sketch_reviews" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "sketch_peer_ratings" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "daily_quizzes" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "daily_quiz_schedules" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "daily_quiz_attempts" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "colleges" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "college_shortlists" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "college_enquiries" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "webinars" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "webinar_registrations" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "student_goals" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "course_checkpoints" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "checkpoint_completions" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "topic_study_marks" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "cohorts" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001',
ADD COLUMN "institute_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000101';

-- AlterTable
ALTER TABLE "cohort_mentors" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "deletion_requests" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "cohort_members" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "lesson_questions" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "lesson_question_answers" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "sketch_comments" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "test_shares" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "test_share_visits" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "sketch_rubrics" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "sketch_works" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "sketch_versions" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "sketch_work_views" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "sketch_claps" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "sketch_work_comments" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "sketch_reports" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "sketch_version_ratings" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "sketch_peer_feedback" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "user_seen" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "topic_marks" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "staff_requests" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "class_sessions" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "attendance_records" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "quiz_cohorts" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "progress_reports" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "mentor_shoutouts" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';

-- AlterTable
ALTER TABLE "batch_announcements" ADD COLUMN "client_id" UUID NOT NULL DEFAULT 'e0a00000-0000-4000-8000-000000000001';



-- CreateIndex
CREATE UNIQUE INDEX "clients_slug_key" ON "clients"("slug");

-- CreateIndex
CREATE INDEX "institutes_client_id_idx" ON "institutes"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "institutes_client_id_code_key" ON "institutes"("client_id", "code");

-- CreateIndex
CREATE INDEX "users_institute_id_idx" ON "users"("institute_id");

-- CreateIndex
CREATE INDEX "users_client_id_idx" ON "users"("client_id");

-- CreateIndex
CREATE INDEX "user_roles_client_id_idx" ON "user_roles"("client_id");

-- CreateIndex
CREATE INDEX "consent_records_client_id_idx" ON "consent_records"("client_id");

-- CreateIndex
CREATE INDEX "audit_logs_client_id_idx" ON "audit_logs"("client_id");

-- CreateIndex
CREATE INDEX "categories_client_id_idx" ON "categories"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "categories_client_id_slug_key" ON "categories"("client_id", "slug");

-- CreateIndex
CREATE INDEX "courses_client_id_idx" ON "courses"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "courses_client_id_slug_key" ON "courses"("client_id", "slug");

-- CreateIndex
CREATE INDEX "subjects_client_id_idx" ON "subjects"("client_id");

-- CreateIndex
CREATE INDEX "topics_client_id_idx" ON "topics"("client_id");

-- CreateIndex
CREATE INDEX "modules_client_id_idx" ON "modules"("client_id");

-- CreateIndex
CREATE INDEX "lessons_client_id_idx" ON "lessons"("client_id");

-- CreateIndex
CREATE INDEX "lesson_progress_client_id_idx" ON "lesson_progress"("client_id");

-- CreateIndex
CREATE INDEX "questions_client_id_idx" ON "questions"("client_id");

-- CreateIndex
CREATE INDEX "question_options_client_id_idx" ON "question_options"("client_id");

-- CreateIndex
CREATE INDEX "quizzes_client_id_idx" ON "quizzes"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "quizzes_client_id_slug_key" ON "quizzes"("client_id", "slug");

-- CreateIndex
CREATE INDEX "quiz_sections_client_id_idx" ON "quiz_sections"("client_id");

-- CreateIndex
CREATE INDEX "quiz_questions_client_id_idx" ON "quiz_questions"("client_id");

-- CreateIndex
CREATE INDEX "quiz_attempts_client_id_idx" ON "quiz_attempts"("client_id");

-- CreateIndex
CREATE INDEX "quiz_attempt_answers_client_id_idx" ON "quiz_attempt_answers"("client_id");

-- CreateIndex
CREATE INDEX "assignment_templates_client_id_idx" ON "assignment_templates"("client_id");

-- CreateIndex
CREATE INDEX "assignments_client_id_idx" ON "assignments"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "assignments_client_id_slug_key" ON "assignments"("client_id", "slug");

-- CreateIndex
CREATE INDEX "rubric_criteria_client_id_idx" ON "rubric_criteria"("client_id");

-- CreateIndex
CREATE INDEX "assignment_submissions_client_id_idx" ON "assignment_submissions"("client_id");

-- CreateIndex
CREATE INDEX "submission_files_client_id_idx" ON "submission_files"("client_id");

-- CreateIndex
CREATE INDEX "assignment_reviews_client_id_idx" ON "assignment_reviews"("client_id");

-- CreateIndex
CREATE INDEX "rubric_scores_client_id_idx" ON "rubric_scores"("client_id");

-- CreateIndex
CREATE INDEX "assignment_comments_client_id_idx" ON "assignment_comments"("client_id");

-- CreateIndex
CREATE INDEX "mentor_profiles_client_id_idx" ON "mentor_profiles"("client_id");

-- CreateIndex
CREATE INDEX "mentor_assignments_client_id_idx" ON "mentor_assignments"("client_id");

-- CreateIndex
CREATE INDEX "mentor_notes_client_id_idx" ON "mentor_notes"("client_id");

-- CreateIndex
CREATE INDEX "mentor_tasks_client_id_idx" ON "mentor_tasks"("client_id");

-- CreateIndex
CREATE INDEX "mentor_feedback_client_id_idx" ON "mentor_feedback"("client_id");

-- CreateIndex
CREATE INDEX "mentor_meetings_client_id_idx" ON "mentor_meetings"("client_id");

-- CreateIndex
CREATE INDEX "community_profiles_client_id_idx" ON "community_profiles"("client_id");

-- CreateIndex
CREATE INDEX "reputation_events_client_id_idx" ON "reputation_events"("client_id");

-- CreateIndex
CREATE INDEX "forum_categories_client_id_idx" ON "forum_categories"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "forum_categories_client_id_slug_key" ON "forum_categories"("client_id", "slug");

-- CreateIndex
CREATE INDEX "forum_boards_client_id_idx" ON "forum_boards"("client_id");

-- CreateIndex
CREATE INDEX "threads_client_id_idx" ON "threads"("client_id");

-- CreateIndex
CREATE INDEX "replies_client_id_idx" ON "replies"("client_id");

-- CreateIndex
CREATE INDEX "community_likes_client_id_idx" ON "community_likes"("client_id");

-- CreateIndex
CREATE INDEX "community_bookmarks_client_id_idx" ON "community_bookmarks"("client_id");

-- CreateIndex
CREATE INDEX "thread_follows_client_id_idx" ON "thread_follows"("client_id");

-- CreateIndex
CREATE INDEX "community_reports_client_id_idx" ON "community_reports"("client_id");

-- CreateIndex
CREATE INDEX "community_attachments_client_id_idx" ON "community_attachments"("client_id");

-- CreateIndex
CREATE INDEX "enrollments_client_id_idx" ON "enrollments"("client_id");

-- CreateIndex
CREATE INDEX "coupons_client_id_idx" ON "coupons"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "coupons_client_id_code_key" ON "coupons"("client_id", "code");

-- CreateIndex
CREATE INDEX "orders_client_id_idx" ON "orders"("client_id");

-- CreateIndex
CREATE INDEX "payments_client_id_idx" ON "payments"("client_id");

-- CreateIndex
CREATE INDEX "invoices_client_id_idx" ON "invoices"("client_id");

-- CreateIndex
CREATE INDEX "refunds_client_id_idx" ON "refunds"("client_id");

-- CreateIndex
CREATE INDEX "notification_templates_client_id_idx" ON "notification_templates"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "notification_templates_client_id_event_type_channel_key" ON "notification_templates"("client_id", "event_type", "channel");

-- CreateIndex
CREATE INDEX "notification_preferences_client_id_idx" ON "notification_preferences"("client_id");

-- CreateIndex
CREATE INDEX "notifications_client_id_idx" ON "notifications"("client_id");

-- CreateIndex
CREATE INDEX "notification_deliveries_client_id_idx" ON "notification_deliveries"("client_id");

-- CreateIndex
CREATE INDEX "web_push_subscriptions_client_id_idx" ON "web_push_subscriptions"("client_id");

-- CreateIndex
CREATE INDEX "scheduled_reports_client_id_idx" ON "scheduled_reports"("client_id");

-- CreateIndex
CREATE INDEX "recommendation_feature_flags_client_id_idx" ON "recommendation_feature_flags"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "recommendation_feature_flags_client_id_type_key" ON "recommendation_feature_flags"("client_id", "type");

-- CreateIndex
CREATE INDEX "cms_assets_client_id_idx" ON "cms_assets"("client_id");

-- CreateIndex
CREATE INDEX "cms_asset_usages_client_id_idx" ON "cms_asset_usages"("client_id");

-- CreateIndex
CREATE INDEX "cms_pages_client_id_idx" ON "cms_pages"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "cms_pages_client_id_slug_key" ON "cms_pages"("client_id", "slug");

-- CreateIndex
CREATE INDEX "cms_faq_items_client_id_idx" ON "cms_faq_items"("client_id");

-- CreateIndex
CREATE INDEX "cms_announcements_client_id_idx" ON "cms_announcements"("client_id");

-- CreateIndex
CREATE INDEX "cms_banners_client_id_idx" ON "cms_banners"("client_id");

-- CreateIndex
CREATE INDEX "cms_content_versions_client_id_idx" ON "cms_content_versions"("client_id");

-- CreateIndex
CREATE INDEX "xp_events_client_id_idx" ON "xp_events"("client_id");

-- CreateIndex
CREATE INDEX "topic_ratings_client_id_idx" ON "topic_ratings"("client_id");

-- CreateIndex
CREATE INDEX "past_paper_stats_client_id_idx" ON "past_paper_stats"("client_id");

-- CreateIndex
CREATE INDEX "practice_categories_client_id_idx" ON "practice_categories"("client_id");

-- CreateIndex
CREATE INDEX "question_reports_client_id_idx" ON "question_reports"("client_id");

-- CreateIndex
CREATE INDEX "question_doubts_client_id_idx" ON "question_doubts"("client_id");

-- CreateIndex
CREATE INDEX "doubt_claps_client_id_idx" ON "doubt_claps"("client_id");

-- CreateIndex
CREATE INDEX "sketch_reviews_client_id_idx" ON "sketch_reviews"("client_id");

-- CreateIndex
CREATE INDEX "sketch_peer_ratings_client_id_idx" ON "sketch_peer_ratings"("client_id");

-- CreateIndex
CREATE INDEX "daily_quizzes_client_id_idx" ON "daily_quizzes"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "daily_quizzes_client_id_date_scope_key" ON "daily_quizzes"("client_id", "date", "scope");

-- CreateIndex
CREATE INDEX "daily_quiz_schedules_client_id_idx" ON "daily_quiz_schedules"("client_id");

-- CreateIndex
CREATE INDEX "daily_quiz_attempts_client_id_idx" ON "daily_quiz_attempts"("client_id");

-- CreateIndex
CREATE INDEX "colleges_client_id_idx" ON "colleges"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "colleges_client_id_slug_key" ON "colleges"("client_id", "slug");

-- CreateIndex
CREATE INDEX "college_shortlists_client_id_idx" ON "college_shortlists"("client_id");

-- CreateIndex
CREATE INDEX "college_enquiries_client_id_idx" ON "college_enquiries"("client_id");

-- CreateIndex
CREATE INDEX "webinars_client_id_idx" ON "webinars"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "webinars_client_id_slug_key" ON "webinars"("client_id", "slug");

-- CreateIndex
CREATE INDEX "webinar_registrations_client_id_idx" ON "webinar_registrations"("client_id");

-- CreateIndex
CREATE INDEX "student_goals_client_id_idx" ON "student_goals"("client_id");

-- CreateIndex
CREATE INDEX "course_checkpoints_client_id_idx" ON "course_checkpoints"("client_id");

-- CreateIndex
CREATE INDEX "checkpoint_completions_client_id_idx" ON "checkpoint_completions"("client_id");

-- CreateIndex
CREATE INDEX "topic_study_marks_client_id_idx" ON "topic_study_marks"("client_id");

-- CreateIndex
CREATE INDEX "cohorts_institute_id_idx" ON "cohorts"("institute_id");

-- CreateIndex
CREATE INDEX "cohorts_client_id_idx" ON "cohorts"("client_id");

-- CreateIndex
CREATE INDEX "cohort_mentors_client_id_idx" ON "cohort_mentors"("client_id");

-- CreateIndex
CREATE INDEX "deletion_requests_client_id_idx" ON "deletion_requests"("client_id");

-- CreateIndex
CREATE INDEX "cohort_members_client_id_idx" ON "cohort_members"("client_id");

-- CreateIndex
CREATE INDEX "lesson_questions_client_id_idx" ON "lesson_questions"("client_id");

-- CreateIndex
CREATE INDEX "lesson_question_answers_client_id_idx" ON "lesson_question_answers"("client_id");

-- CreateIndex
CREATE INDEX "sketch_comments_client_id_idx" ON "sketch_comments"("client_id");

-- CreateIndex
CREATE INDEX "test_shares_client_id_idx" ON "test_shares"("client_id");

-- CreateIndex
CREATE INDEX "test_share_visits_client_id_idx" ON "test_share_visits"("client_id");

-- CreateIndex
CREATE INDEX "sketch_rubrics_client_id_idx" ON "sketch_rubrics"("client_id");

-- CreateIndex
CREATE INDEX "sketch_works_client_id_idx" ON "sketch_works"("client_id");

-- CreateIndex
CREATE INDEX "sketch_versions_client_id_idx" ON "sketch_versions"("client_id");

-- CreateIndex
CREATE INDEX "sketch_work_views_client_id_idx" ON "sketch_work_views"("client_id");

-- CreateIndex
CREATE INDEX "sketch_claps_client_id_idx" ON "sketch_claps"("client_id");

-- CreateIndex
CREATE INDEX "sketch_work_comments_client_id_idx" ON "sketch_work_comments"("client_id");

-- CreateIndex
CREATE INDEX "sketch_reports_client_id_idx" ON "sketch_reports"("client_id");

-- CreateIndex
CREATE INDEX "sketch_version_ratings_client_id_idx" ON "sketch_version_ratings"("client_id");

-- CreateIndex
CREATE INDEX "sketch_peer_feedback_client_id_idx" ON "sketch_peer_feedback"("client_id");

-- CreateIndex
CREATE INDEX "user_seen_client_id_idx" ON "user_seen"("client_id");

-- CreateIndex
CREATE INDEX "topic_marks_client_id_idx" ON "topic_marks"("client_id");

-- CreateIndex
CREATE INDEX "staff_requests_client_id_idx" ON "staff_requests"("client_id");

-- CreateIndex
CREATE INDEX "class_sessions_client_id_idx" ON "class_sessions"("client_id");

-- CreateIndex
CREATE INDEX "attendance_records_client_id_idx" ON "attendance_records"("client_id");

-- CreateIndex
CREATE INDEX "quiz_cohorts_client_id_idx" ON "quiz_cohorts"("client_id");

-- CreateIndex
CREATE INDEX "progress_reports_client_id_idx" ON "progress_reports"("client_id");

-- CreateIndex
CREATE INDEX "mentor_shoutouts_client_id_idx" ON "mentor_shoutouts"("client_id");

-- CreateIndex
CREATE INDEX "batch_announcements_client_id_idx" ON "batch_announcements"("client_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_institute_id_fkey" FOREIGN KEY ("institute_id") REFERENCES "institutes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cohorts" ADD CONSTRAINT "cohorts_institute_id_fkey" FOREIGN KEY ("institute_id") REFERENCES "institutes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- Existing rows now belong to the demo client; new rows take the client from
-- the request (app.client_id), which the API's Prisma extension always sets.
ALTER TABLE "users" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "user_roles" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "consent_records" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "audit_logs" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "categories" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "courses" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "subjects" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "topics" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "modules" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "lessons" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "lesson_progress" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "questions" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "question_options" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "quizzes" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "quiz_sections" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "quiz_questions" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "quiz_attempts" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "quiz_attempt_answers" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "assignment_templates" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "assignments" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "rubric_criteria" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "assignment_submissions" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "submission_files" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "assignment_reviews" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "rubric_scores" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "assignment_comments" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "mentor_profiles" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "mentor_assignments" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "mentor_notes" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "mentor_tasks" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "mentor_feedback" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "mentor_meetings" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "community_profiles" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "reputation_events" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "forum_categories" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "forum_boards" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "threads" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "replies" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "community_likes" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "community_bookmarks" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "thread_follows" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "community_reports" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "community_attachments" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "enrollments" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "coupons" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "orders" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "payments" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "invoices" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "refunds" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "notification_templates" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "notification_preferences" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "notifications" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "notification_deliveries" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "web_push_subscriptions" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "scheduled_reports" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "recommendation_feature_flags" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "cms_assets" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "cms_asset_usages" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "cms_pages" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "cms_faq_items" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "cms_announcements" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "cms_banners" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "cms_content_versions" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "xp_events" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "topic_ratings" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "past_paper_stats" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "practice_categories" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "question_reports" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "question_doubts" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "doubt_claps" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "sketch_reviews" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "sketch_peer_ratings" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "daily_quizzes" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "daily_quiz_schedules" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "daily_quiz_attempts" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "colleges" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "college_shortlists" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "college_enquiries" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "webinars" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "webinar_registrations" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "student_goals" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "course_checkpoints" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "checkpoint_completions" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "topic_study_marks" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "cohorts" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "cohort_mentors" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "deletion_requests" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "cohort_members" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "lesson_questions" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "lesson_question_answers" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "sketch_comments" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "test_shares" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "test_share_visits" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "sketch_rubrics" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "sketch_works" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "sketch_versions" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "sketch_work_views" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "sketch_claps" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "sketch_work_comments" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "sketch_reports" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "sketch_version_ratings" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "sketch_peer_feedback" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "user_seen" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "topic_marks" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "staff_requests" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "class_sessions" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "attendance_records" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "quiz_cohorts" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "progress_reports" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "mentor_shoutouts" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "batch_announcements" ALTER COLUMN "client_id" SET DEFAULT (current_setting('app.client_id'::text))::uuid;
ALTER TABLE "cohorts" ALTER COLUMN "institute_id" DROP DEFAULT;

-- Students and mentors belong to the head office; admins stay client-wide.
UPDATE "users" SET "institute_id" = 'e0a00000-0000-4000-8000-000000000101'
WHERE "id" IN (
  SELECT ur."user_id" FROM "user_roles" ur JOIN "roles" r ON r."id" = ur."role_id"
  WHERE r."name" IN ('STUDENT', 'MENTOR', 'REVIEWER', 'GUARDIAN')
);
