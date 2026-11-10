-- AlterEnum
ALTER TYPE "FinanceTxnType" ADD VALUE 'salary';

-- AlterTable
ALTER TABLE "finance_business" ADD COLUMN "is_personal" BOOLEAN NOT NULL DEFAULT false;
