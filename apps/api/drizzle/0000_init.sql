CREATE TABLE "debriefs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mission_id" uuid NOT NULL,
	"player_id" text NOT NULL,
	"status_before" text NOT NULL,
	"status_after" text NOT NULL,
	"progress_before" smallint NOT NULL,
	"progress_after" smallint NOT NULL,
	"note" text,
	"xp_awarded" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" text PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"cover_url" text,
	"release_year" integer,
	"platforms" jsonb NOT NULL,
	"genres" jsonb NOT NULL,
	"time_to_beat_hours" real,
	"main_story_hours" real,
	"completionist_hours" real,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "missions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" text NOT NULL,
	"game_id" text NOT NULL,
	"platform_id" integer NOT NULL,
	"platform_name" text NOT NULL,
	"platform_family" text NOT NULL,
	"format" text,
	"status" text NOT NULL,
	"progress" smallint DEFAULT 0 NOT NULL,
	"max_progress" smallint DEFAULT 0 NOT NULL,
	"hours_played" real,
	"rating" smallint,
	"favourite" boolean DEFAULT false NOT NULL,
	"acquired_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"accomplished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "missions_progress_range" CHECK ("missions"."progress" between 0 and 100),
	CONSTRAINT "missions_max_progress_range" CHECK ("missions"."max_progress" between 0 and 100),
	CONSTRAINT "missions_rating_range" CHECK ("missions"."rating" is null or "missions"."rating" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "player_achievements" (
	"player_id" text NOT NULL,
	"achievement_id" text NOT NULL,
	"unlocked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "player_achievements_player_id_achievement_id_pk" PRIMARY KEY("player_id","achievement_id")
);
--> statement-breakpoint
CREATE TABLE "players" (
	"id" text PRIMARY KEY NOT NULL,
	"callsign" text NOT NULL,
	"xp" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "xp_events" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "xp_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"player_id" text NOT NULL,
	"mission_id" uuid,
	"kind" text NOT NULL,
	"amount" integer NOT NULL,
	"label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "debriefs" ADD CONSTRAINT "debriefs_mission_id_missions_id_fk" FOREIGN KEY ("mission_id") REFERENCES "public"."missions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debriefs" ADD CONSTRAINT "debriefs_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "missions" ADD CONSTRAINT "missions_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "missions" ADD CONSTRAINT "missions_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_achievements" ADD CONSTRAINT "player_achievements_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "xp_events" ADD CONSTRAINT "xp_events_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "xp_events" ADD CONSTRAINT "xp_events_mission_id_missions_id_fk" FOREIGN KEY ("mission_id") REFERENCES "public"."missions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "debriefs_player_created_idx" ON "debriefs" USING btree ("player_id","created_at");--> statement-breakpoint
CREATE INDEX "debriefs_mission_idx" ON "debriefs" USING btree ("mission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "missions_player_game_platform_idx" ON "missions" USING btree ("player_id","game_id","platform_id");--> statement-breakpoint
CREATE INDEX "missions_player_updated_idx" ON "missions" USING btree ("player_id","updated_at");--> statement-breakpoint
CREATE INDEX "xp_events_player_id_idx" ON "xp_events" USING btree ("player_id","id");--> statement-breakpoint
CREATE INDEX "xp_events_mission_idx" ON "xp_events" USING btree ("mission_id");