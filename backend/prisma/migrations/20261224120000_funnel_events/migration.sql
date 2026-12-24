-- How close people came to buying (24 Dec): one row per funnel step, without IP, email or any id.
CREATE TABLE "FunnelEvent" (
    "id" TEXT NOT NULL,
    "step" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "signedIn" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT,
    "medium" TEXT,
    "campaign" TEXT,
    "internal" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FunnelEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FunnelEvent_createdAt_idx" ON "FunnelEvent"("createdAt");
