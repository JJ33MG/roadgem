-- Planner health (24 Dec): trip generation outcomes and the planner's Claude usage per day, for /api/stats `planner`.
CREATE TABLE "PlannerEvent" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'trip',
    "ok" BOOLEAN NOT NULL,
    "reason" TEXT,
    "paid" BOOLEAN NOT NULL DEFAULT false,
    "internal" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlannerEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PlannerEvent_kind_createdAt_idx" ON "PlannerEvent"("kind", "createdAt");
CREATE INDEX "PlannerEvent_reason_createdAt_idx" ON "PlannerEvent"("reason", "createdAt");

CREATE TABLE "ClaudeUsageDay" (
    "day" TEXT NOT NULL,
    "calls" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "costMicroUsd" INTEGER NOT NULL DEFAULT 0,
    "lastOkAt" TIMESTAMP(3),
    "lastFailAt" TIMESTAMP(3),
    "lastFailReason" TEXT,
    CONSTRAINT "ClaudeUsageDay_pkey" PRIMARY KEY ("day")
);
