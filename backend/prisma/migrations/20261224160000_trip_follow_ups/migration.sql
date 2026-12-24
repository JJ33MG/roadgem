-- "Send me this trip" follow-ups (24 Dec): only with the visitor's consent; the id is the unsubscribe key.
CREATE TABLE "TripFollowUp" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "consentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" TEXT,
    "sent" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TripFollowUp_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TripFollowUp_email_tripId_key" ON "TripFollowUp"("email", "tripId");
CREATE INDEX "TripFollowUp_consentAt_idx" ON "TripFollowUp"("consentAt");
