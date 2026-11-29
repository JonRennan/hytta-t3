-- Drizzle can't express exclusion constraints, so this one only exists as SQL.
-- Both ends are inclusive, matching src/lib/calendar/overlap.ts. Adding the
-- constraint fails if the table already contains overlapping bookings.
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE "hytta-t3_booking" ADD CONSTRAINT "booking_no_overlap" EXCLUDE USING gist (
	"cabin_id" WITH =,
	daterange("from_date", "to_date", '[]') WITH &&
);
