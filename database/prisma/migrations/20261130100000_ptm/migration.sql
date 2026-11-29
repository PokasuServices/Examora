-- CreateTable
CREATE TABLE "ptm_events" (
    "client_id" UUID NOT NULL DEFAULT (current_setting('app.client_id'::text))::uuid,
    "institute_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "date" DATE NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "slot_minutes" INTEGER NOT NULL DEFAULT 15,
    "mode" TEXT NOT NULL DEFAULT 'OFFLINE',
    "location" TEXT,
    "meeting_url" TEXT,
    "booking_closes_at" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "cancel_reason" TEXT,
    "published_at" TIMESTAMP(3),
    "reminded_at" TIMESTAMP(3),
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ptm_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ptm_event_cohorts" (
    "client_id" UUID NOT NULL DEFAULT (current_setting('app.client_id'::text))::uuid,
    "event_id" UUID NOT NULL,
    "cohort_id" UUID NOT NULL,

    CONSTRAINT "ptm_event_cohorts_pkey" PRIMARY KEY ("event_id","cohort_id")
);

-- CreateTable
CREATE TABLE "ptm_event_hosts" (
    "client_id" UUID NOT NULL DEFAULT (current_setting('app.client_id'::text))::uuid,
    "event_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "room" TEXT,

    CONSTRAINT "ptm_event_hosts_pkey" PRIMARY KEY ("event_id","user_id")
);

-- CreateTable
CREATE TABLE "ptm_slots" (
    "client_id" UUID NOT NULL DEFAULT (current_setting('app.client_id'::text))::uuid,
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "host_id" UUID NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "blocked" BOOLEAN NOT NULL DEFAULT false,
    "student_id" UUID,
    "booked_by_id" UUID,
    "booked_at" TIMESTAMP(3),
    "attendees" TEXT,
    "agenda" TEXT,
    "outcome" TEXT,
    "notes" TEXT,
    "notes_shared" BOOLEAN NOT NULL DEFAULT false,
    "notes_at" TIMESTAMP(3),

    CONSTRAINT "ptm_slots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ptm_events_client_id_idx" ON "ptm_events"("client_id");

-- CreateIndex
CREATE INDEX "ptm_events_institute_id_date_idx" ON "ptm_events"("institute_id", "date");

-- CreateIndex
CREATE INDEX "ptm_event_cohorts_client_id_idx" ON "ptm_event_cohorts"("client_id");

-- CreateIndex
CREATE INDEX "ptm_event_hosts_client_id_idx" ON "ptm_event_hosts"("client_id");

-- CreateIndex
CREATE INDEX "ptm_slots_client_id_idx" ON "ptm_slots"("client_id");

-- CreateIndex
CREATE INDEX "ptm_slots_student_id_idx" ON "ptm_slots"("student_id");

-- CreateIndex
CREATE INDEX "ptm_slots_host_id_starts_at_idx" ON "ptm_slots"("host_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "ptm_slots_event_id_host_id_starts_at_key" ON "ptm_slots"("event_id", "host_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "ptm_slots_event_id_host_id_student_id_key" ON "ptm_slots"("event_id", "host_id", "student_id");

-- AddForeignKey
ALTER TABLE "ptm_events" ADD CONSTRAINT "ptm_events_institute_id_fkey" FOREIGN KEY ("institute_id") REFERENCES "institutes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ptm_events" ADD CONSTRAINT "ptm_events_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ptm_event_cohorts" ADD CONSTRAINT "ptm_event_cohorts_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ptm_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ptm_event_cohorts" ADD CONSTRAINT "ptm_event_cohorts_cohort_id_fkey" FOREIGN KEY ("cohort_id") REFERENCES "cohorts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ptm_event_hosts" ADD CONSTRAINT "ptm_event_hosts_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ptm_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ptm_event_hosts" ADD CONSTRAINT "ptm_event_hosts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ptm_slots" ADD CONSTRAINT "ptm_slots_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "ptm_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ptm_slots" ADD CONSTRAINT "ptm_slots_host_id_fkey" FOREIGN KEY ("host_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ptm_slots" ADD CONSTRAINT "ptm_slots_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ptm_slots" ADD CONSTRAINT "ptm_slots_booked_by_id_fkey" FOREIGN KEY ("booked_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

