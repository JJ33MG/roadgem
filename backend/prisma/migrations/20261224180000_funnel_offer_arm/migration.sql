-- The discount popup A/B test (24 Dec): which arm a funnel row belongs to (popup | control), null before assignment.
ALTER TABLE "FunnelEvent" ADD COLUMN "arm" TEXT;
