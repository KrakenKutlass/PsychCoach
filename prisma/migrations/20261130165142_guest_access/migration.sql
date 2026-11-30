-- AlterTable
ALTER TABLE "users" ADD COLUMN     "isAnonymous" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "users_isAnonymous_updatedAt_idx" ON "users"("isAnonymous", "updatedAt");
