-- Compliance deadline tracker: incorporation date + idempotent reminder log.
ALTER TABLE "organization" ADD COLUMN "incorporated_on" TIMESTAMP(3);

CREATE TABLE "compliance_reminder" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "due_date" TIMESTAMP(3) NOT NULL,
    "offset_days" INTEGER NOT NULL,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "compliance_reminder_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "compliance_reminder_unique"
  ON "compliance_reminder"("organization_id", "kind", "due_date", "offset_days");
CREATE INDEX "compliance_reminder_organization_id_idx"
  ON "compliance_reminder"("organization_id");
