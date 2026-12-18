ALTER TABLE "games" ADD COLUMN "shut_down" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- The endless guess has changed, and shut-down games are new: refresh each saved game from the catalog the next time it's used.
UPDATE "games" SET "synced_at" = '1970-01-01T00:00:00Z';
