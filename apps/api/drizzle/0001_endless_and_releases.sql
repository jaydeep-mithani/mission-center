ALTER TABLE "games" ADD COLUMN "release_date" date;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "release_precision" text;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "modes" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "endless" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "missions" ADD COLUMN "endless" boolean;--> statement-breakpoint
ALTER TABLE "missions" ADD COLUMN "max_hours_played" real DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Ribbons are paid above the most hours ever logged, which for existing missions is what they show now.
UPDATE "missions" SET "max_hours_played" = coalesce("hours_played", 0);--> statement-breakpoint
-- Saved games have no release dates or modes yet: refresh each from the catalog the next time it's used.
UPDATE "games" SET "synced_at" = '1970-01-01T00:00:00Z';