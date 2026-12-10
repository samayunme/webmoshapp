-- Service checklists that drive order/formation status.

ALTER TABLE "service"
  ADD COLUMN "checklist_steps" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "stuck_after_days" INTEGER;

ALTER TABLE "service_order" ADD COLUMN "needs_action_reason" TEXT;
ALTER TABLE "organization" ADD COLUMN "needs_action_reason" TEXT;

CREATE TABLE "checklist_item" (
    "id" TEXT NOT NULL,
    "service_order_id" TEXT,
    "organization_id" TEXT,
    "label" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "done_by_id" TEXT,
    "done_by_email" TEXT,
    "done_at" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "checklist_item_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "checklist_item_service_order_id_idx" ON "checklist_item"("service_order_id");
CREATE INDEX "checklist_item_organization_id_idx" ON "checklist_item"("organization_id");

ALTER TABLE "checklist_item"
  ADD CONSTRAINT "checklist_item_service_order_id_fkey"
  FOREIGN KEY ("service_order_id") REFERENCES "service_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "checklist_item"
  ADD CONSTRAINT "checklist_item_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
