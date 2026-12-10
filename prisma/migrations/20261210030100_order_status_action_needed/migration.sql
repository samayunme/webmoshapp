-- New terminal "needs action" state for service orders (rejected/blocked).
ALTER TYPE "ServiceOrderStatus" ADD VALUE IF NOT EXISTS 'action_needed';
