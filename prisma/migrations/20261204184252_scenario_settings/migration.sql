-- AlterEnum
ALTER TYPE "AssessmentStatus" ADD VALUE 'SKIPPED';

-- CreateTable
CREATE TABLE "scenario_settings" (
    "scenarioId" TEXT NOT NULL,
    "accessTier" TEXT,
    "visible" BOOLEAN,
    "voiceEnabled" BOOLEAN,
    "guidedEnabled" BOOLEAN,
    "ruptureTolerance" TEXT,
    "feedbackEnabled" BOOLEAN,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scenario_settings_pkey" PRIMARY KEY ("scenarioId")
);

-- CreateTable
CREATE TABLE "app_settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_settings_pkey" PRIMARY KEY ("key")
);

-- AddForeignKey
ALTER TABLE "scenario_settings" ADD CONSTRAINT "scenario_settings_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "scenarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
