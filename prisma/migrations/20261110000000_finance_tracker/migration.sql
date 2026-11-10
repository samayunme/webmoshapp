-- CreateEnum
CREATE TYPE "FinanceAccountType" AS ENUM ('bank', 'mfs', 'cash', 'card', 'other');

-- CreateEnum
CREATE TYPE "FinanceTxnType" AS ENUM ('income', 'expense', 'transfer', 'jar_in', 'jar_out');

-- CreateTable
CREATE TABLE "finance_account" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "FinanceAccountType" NOT NULL DEFAULT 'bank',
    "provider" TEXT,
    "opening_balance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "color" TEXT,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finance_account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_business" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finance_business_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_jar" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "target" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "color" TEXT,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finance_jar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_transaction" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "type" "FinanceTxnType" NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    "category" TEXT,
    "account_id" TEXT,
    "to_account_id" TEXT,
    "business_id" TEXT,
    "jar_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finance_transaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "finance_account_owner_id_idx" ON "finance_account"("owner_id");
CREATE INDEX "finance_business_owner_id_idx" ON "finance_business"("owner_id");
CREATE INDEX "finance_jar_owner_id_idx" ON "finance_jar"("owner_id");
CREATE INDEX "finance_transaction_owner_id_idx" ON "finance_transaction"("owner_id");
CREATE INDEX "finance_transaction_date_idx" ON "finance_transaction"("date");
