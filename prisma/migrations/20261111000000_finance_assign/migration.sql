-- AlterEnum
ALTER TYPE "FinanceTxnType" ADD VALUE 'assign';

-- AlterTable
ALTER TABLE "finance_transaction" ADD COLUMN "to_business_id" TEXT;
