-- When the buyer's confirmation mail was accepted (29 Dec, the Brain's customer checklist). Nullable: old code keeps working.
ALTER TABLE "Purchase" ADD COLUMN "mailedAt" TIMESTAMP(3);
