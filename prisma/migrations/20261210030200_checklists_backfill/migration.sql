-- Backfill: seed service checklist templates, then create checklist items for
-- existing orders and formations. Completed items are ticked; open ones are not.
-- Re-runnable (NOT EXISTS / cardinality guards).

-- 1. Seed Service.checklist_steps for services that have none yet.
UPDATE "service" SET "checklist_steps" =
  ARRAY['Requirements received','Design / build in progress','Review with client','Delivered']
WHERE "type" = 'wordpress' AND cardinality("checklist_steps") = 0;

UPDATE "service" SET "checklist_steps" =
  ARRAY['Documents received','Application submitted','Verification requested by provider','Approved / rejected']
WHERE lower(coalesce("category", '')) IN ('stripe','paypal','wise','payoneer')
  AND cardinality("checklist_steps") = 0;

UPDATE "service" SET "checklist_steps" = ARRAY['Started','In progress','Completed']
WHERE cardinality("checklist_steps") = 0;

-- 2. Checklist items for existing service orders (from their service template).
INSERT INTO "checklist_item" ("id","service_order_id","label","position","done","createdAt")
SELECT gen_random_uuid()::text, so."id", step.label, (step.ord - 1)::int,
       (so."status" = 'completed'), now()
FROM "service_order" so
JOIN "service" s ON s."id" = so."serviceId"
CROSS JOIN LATERAL unnest(s."checklist_steps") WITH ORDINALITY AS step(label, ord)
WHERE cardinality(s."checklist_steps") > 0
  AND NOT EXISTS (SELECT 1 FROM "checklist_item" ci WHERE ci."service_order_id" = so."id");

-- 3. Checklist items for existing formations (UK template unless country = US).
INSERT INTO "checklist_item" ("id","organization_id","label","position","done","createdAt")
SELECT gen_random_uuid()::text, o."id", step.label, (step.ord - 1)::int,
       (o."status" = 'completed'), now()
FROM "organization" o
CROSS JOIN LATERAL unnest(ARRAY[
  'Details received','ID documents verified','Submitted to Companies House',
  'Incorporated (company number saved)','Documents sent to client'
]) WITH ORDINALITY AS step(label, ord)
WHERE o."type" = 'company' AND o."deleted_at" IS NULL
  AND lower(coalesce(o."country", 'uk')) <> 'us'
  AND NOT EXISTS (SELECT 1 FROM "checklist_item" ci WHERE ci."organization_id" = o."id");

INSERT INTO "checklist_item" ("id","organization_id","label","position","done","createdAt")
SELECT gen_random_uuid()::text, o."id", step.label, (step.ord - 1)::int,
       (o."status" = 'completed'), now()
FROM "organization" o
CROSS JOIN LATERAL unnest(ARRAY[
  'Details received','Filed with state','EIN applied','EIN received','Documents sent'
]) WITH ORDINALITY AS step(label, ord)
WHERE o."type" = 'company' AND o."deleted_at" IS NULL
  AND lower(coalesce(o."country", '')) = 'us'
  AND NOT EXISTS (SELECT 1 FROM "checklist_item" ci WHERE ci."organization_id" = o."id");
