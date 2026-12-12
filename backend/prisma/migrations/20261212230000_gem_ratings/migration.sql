-- CreateTable
CREATE TABLE "GemRating" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "recommend" BOOLEAN NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "noteStatus" TEXT NOT NULL DEFAULT 'none',
    "noteCheckAttempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GemRating_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GemRating_placeId_idx" ON "GemRating"("placeId");

-- CreateIndex
CREATE INDEX "GemRating_noteStatus_updatedAt_idx" ON "GemRating"("noteStatus", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "GemRating_userId_placeId_key" ON "GemRating"("userId", "placeId");

-- AddForeignKey
ALTER TABLE "GemRating" ADD CONSTRAINT "GemRating_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

