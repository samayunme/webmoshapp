-- Fixes for the first checklist backfill:
-- 1) completed orders/companies whose ticked steps have no done_at → use the
--    parent's completion time (service_order.updatedAt; organization.createdAt).
-- 2) orders in "processing" with zero ticked steps → tick the first step so the
--    status matches reality.

UPDATE "checklist_item" ci
SET "done_at" = so."updatedAt"
FROM "service_order" so
WHERE ci."service_order_id" = so."id"
  AND ci."done" = true AND ci."done_at" IS NULL;

UPDATE "checklist_item" ci
SET "done_at" = o."createdAt"
FROM "organization" o
WHERE ci."organization_id" = o."id"
  AND ci."done" = true AND ci."done_at" IS NULL;

-- Tick the first (position 0) step of processing orders that have no ticked step.
UPDATE "checklist_item" ci
SET "done" = true,
    "done_by_email" = 'backfill',
    "done_at" = COALESCE(
      (SELECT so."updatedAt" FROM "service_order" so WHERE so."id" = ci."service_order_id"),
      CURRENT_TIMESTAMP
    )
WHERE ci."position" = 0
  AND ci."service_order_id" IN (
    SELECT so."id" FROM "service_order" so
    WHERE so."status" = 'processing'
      AND NOT EXISTS (
        SELECT 1 FROM "checklist_item" c2
        WHERE c2."service_order_id" = so."id" AND c2."done" = true
      )
  );
