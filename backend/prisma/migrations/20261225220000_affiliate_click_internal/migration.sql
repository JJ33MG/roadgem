-- Booking clicks of real visitors only (25 Dec): a click from our own scripts or marked sessions is kept but marked
-- internal, like trips and visits since 22 Dec. "checked" says the request was looked at when the click was stored
-- (user agent, our marker, the account): rows from before this migration keep checked = false, because nothing about
-- the request was stored then, so /api/stats reports them as "origin unknown" instead of calling them customers.
-- Two columns with a constant default: no table rewrite, and the previous code keeps working while this deploys.
ALTER TABLE "AffiliateClick" ADD COLUMN "internal" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "AffiliateClick" ADD COLUMN "checked" BOOLEAN NOT NULL DEFAULT false;
