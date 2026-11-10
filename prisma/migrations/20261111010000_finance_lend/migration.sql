-- AlterEnum
ALTER TYPE "FinanceTxnType" ADD VALUE 'lend';
ALTER TYPE "FinanceTxnType" ADD VALUE 'lend_repay';

-- AlterTable
ALTER TABLE "finance_transaction" ADD COLUMN "counterparty" TEXT;
