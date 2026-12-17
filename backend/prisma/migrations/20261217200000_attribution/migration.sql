-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "firstCampaign" TEXT,
ADD COLUMN     "firstContent" TEXT,
ADD COLUMN     "firstLanding" TEXT,
ADD COLUMN     "firstMedium" TEXT,
ADD COLUMN     "firstReferrer" TEXT,
ADD COLUMN     "firstSeenAt" TIMESTAMP(3),
ADD COLUMN     "firstSource" TEXT,
ADD COLUMN     "lastCampaign" TEXT,
ADD COLUMN     "lastContent" TEXT,
ADD COLUMN     "lastLanding" TEXT,
ADD COLUMN     "lastMedium" TEXT,
ADD COLUMN     "lastReferrer" TEXT,
ADD COLUMN     "lastSource" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "firstCampaign" TEXT,
ADD COLUMN     "firstContent" TEXT,
ADD COLUMN     "firstLanding" TEXT,
ADD COLUMN     "firstMedium" TEXT,
ADD COLUMN     "firstReferrer" TEXT,
ADD COLUMN     "firstSeenAt" TIMESTAMP(3),
ADD COLUMN     "firstSource" TEXT,
ADD COLUMN     "lastCampaign" TEXT,
ADD COLUMN     "lastContent" TEXT,
ADD COLUMN     "lastLanding" TEXT,
ADD COLUMN     "lastMedium" TEXT,
ADD COLUMN     "lastReferrer" TEXT,
ADD COLUMN     "lastSource" TEXT;

-- CreateTable
CREATE TABLE "Visit" (
    "id" TEXT NOT NULL,
    "first" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT NOT NULL,
    "medium" TEXT,
    "campaign" TEXT,
    "content" TEXT,
    "referrer" TEXT,
    "landing" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Visit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Purchase" (
    "id" TEXT NOT NULL,
    "stripeSessionId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL DEFAULT 0,
    "userId" TEXT,
    "tripId" TEXT,
    "firstSource" TEXT,
    "firstMedium" TEXT,
    "firstCampaign" TEXT,
    "firstContent" TEXT,
    "firstLanding" TEXT,
    "lastSource" TEXT,
    "lastMedium" TEXT,
    "lastCampaign" TEXT,
    "lastContent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Purchase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Visit_createdAt_idx" ON "Visit"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Purchase_stripeSessionId_key" ON "Purchase"("stripeSessionId");

-- CreateIndex
CREATE INDEX "Purchase_createdAt_idx" ON "Purchase"("createdAt");
