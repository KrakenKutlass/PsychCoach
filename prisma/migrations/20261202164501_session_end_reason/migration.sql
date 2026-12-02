-- CreateEnum
CREATE TYPE "SessionEndReason" AS ENUM ('STUDENT_ENDED', 'CLIENT_LEFT');

-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "endReason" "SessionEndReason";
