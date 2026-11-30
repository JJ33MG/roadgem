-- AlterTable
ALTER TABLE "User" ADD COLUMN     "tripPassCredits" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Gift" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "toName" TEXT,
    "fromName" TEXT,
    "message" TEXT,
    "buyerUserId" TEXT,
    "paidAt" TIMESTAMP(3),
    "redeemedAt" TIMESTAMP(3),
    "redeemedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Gift_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Gift_code_key" ON "Gift"("code");


