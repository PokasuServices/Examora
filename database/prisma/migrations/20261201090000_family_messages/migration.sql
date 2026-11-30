-- CreateTable
CREATE TABLE "family_threads" (
    "client_id" UUID NOT NULL DEFAULT (current_setting('app.client_id'::text))::uuid,
    "institute_id" UUID NOT NULL,
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "parent_id" UUID NOT NULL,
    "subject" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "last_message_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_author_id" UUID,
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "family_threads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "family_messages" (
    "client_id" UUID NOT NULL DEFAULT (current_setting('app.client_id'::text))::uuid,
    "id" UUID NOT NULL,
    "thread_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "family_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "family_thread_reads" (
    "client_id" UUID NOT NULL DEFAULT (current_setting('app.client_id'::text))::uuid,
    "thread_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "last_read_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "family_thread_reads_pkey" PRIMARY KEY ("thread_id","user_id")
);

-- CreateIndex
CREATE INDEX "family_threads_client_id_idx" ON "family_threads"("client_id");

-- CreateIndex
CREATE INDEX "family_threads_institute_id_last_message_at_idx" ON "family_threads"("institute_id", "last_message_at");

-- CreateIndex
CREATE INDEX "family_threads_parent_id_idx" ON "family_threads"("parent_id");

-- CreateIndex
CREATE INDEX "family_threads_student_id_idx" ON "family_threads"("student_id");

-- CreateIndex
CREATE INDEX "family_messages_client_id_idx" ON "family_messages"("client_id");

-- CreateIndex
CREATE INDEX "family_messages_thread_id_created_at_idx" ON "family_messages"("thread_id", "created_at");

-- CreateIndex
CREATE INDEX "family_thread_reads_client_id_idx" ON "family_thread_reads"("client_id");

-- AddForeignKey
ALTER TABLE "family_threads" ADD CONSTRAINT "family_threads_institute_id_fkey" FOREIGN KEY ("institute_id") REFERENCES "institutes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_threads" ADD CONSTRAINT "family_threads_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_threads" ADD CONSTRAINT "family_threads_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_messages" ADD CONSTRAINT "family_messages_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "family_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_messages" ADD CONSTRAINT "family_messages_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_thread_reads" ADD CONSTRAINT "family_thread_reads_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "family_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_thread_reads" ADD CONSTRAINT "family_thread_reads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

