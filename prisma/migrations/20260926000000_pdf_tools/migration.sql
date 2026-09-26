-- CreateTable
CREATE TABLE "pdf_job" (
    "id" TEXT NOT NULL,
    "tool" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "input_keys" TEXT[],
    "output_key" TEXT,
    "page_count" INTEGER,
    "options" JSONB,
    "error" TEXT,
    "created_by_id" TEXT NOT NULL,
    "queued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),

    CONSTRAINT "pdf_job_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pdf_job_created_by_id_idx" ON "pdf_job"("created_by_id");

-- CreateIndex
CREATE INDEX "pdf_job_status_idx" ON "pdf_job"("status");

-- CreateTable
CREATE TABLE "pdf_signature" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pdf_signature_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pdf_signature_user_id_idx" ON "pdf_signature"("user_id");
