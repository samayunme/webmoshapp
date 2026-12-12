-- US states a client can register an LLC in, with the filing fee we charge.
-- Admin-editable so fees can be corrected without a deploy.

CREATE TABLE "us_state" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fee" DOUBLE PRECISION NOT NULL,
    "note" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "us_state_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "us_state_code_key" ON "us_state"("code");

-- Seed the states we currently offer. Fees are starting values: verify and
-- adjust them from the admin States page, they are not fixed in code.
INSERT INTO "us_state" ("id", "code", "name", "fee", "note", "position") VALUES
  ('usst_nm', 'NM', 'New Mexico', 50,  'No annual report',            1),
  ('usst_wy', 'WY', 'Wyoming',    100, 'Annual report from $60',      2),
  ('usst_de', 'DE', 'Delaware',   110, 'Franchise tax $300/yr',       3),
  ('usst_fl', 'FL', 'Florida',    125, 'Annual report $138.75',       4),
  ('usst_tx', 'TX', 'Texas',      300, 'No annual report fee',        5),
  ('usst_ca', 'CA', 'California', 70,  '$800 annual franchise tax',   6),
  ('usst_ny', 'NY', 'New York',   200, 'Newspaper publication required', 7),
  ('usst_nv', 'NV', 'Nevada',     425, 'Includes state business licence', 8),
  ('usst_co', 'CO', 'Colorado',   50,  'Periodic report $25',         9),
  ('usst_oh', 'OH', 'Ohio',       99,  'No annual report',            10)
ON CONFLICT ("code") DO NOTHING;
