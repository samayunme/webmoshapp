-- Internal notes + draft invoices for the expanded MCP.
ALTER TABLE "invoice" ADD COLUMN "is_draft" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "internal_note" (
    "id" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "author_id" TEXT,
    "author_email" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "internal_note_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "internal_note_target_idx" ON "internal_note"("target_type", "target_id");
