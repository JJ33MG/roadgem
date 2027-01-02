-- Billed Google calls per day and kind (2 Jan, after the first Google Cloud bill). New table only.
CREATE TABLE "GoogleUsageDay" (
    "day" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "calls" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "GoogleUsageDay_pkey" PRIMARY KEY ("day", "kind")
);
