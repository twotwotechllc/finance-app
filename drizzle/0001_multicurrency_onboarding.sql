CREATE TABLE "fx_rates" (
	"date" date NOT NULL,
	"currency" varchar(3) NOT NULL,
	"rate" numeric(24, 10) NOT NULL,
	"source" text NOT NULL,
	CONSTRAINT "fx_rates_date_currency_pk" PRIMARY KEY("date","currency")
);
--> statement-breakpoint
ALTER TABLE "accounts" ALTER COLUMN "currency" SET DATA TYPE varchar(3) USING "currency"::text;--> statement-breakpoint
ALTER TABLE "exchange_rates" ALTER COLUMN "currency" SET DATA TYPE varchar(3) USING "currency"::text;--> statement-breakpoint
ALTER TABLE "person_entries" ALTER COLUMN "currency" SET DATA TYPE varchar(3) USING "currency"::text;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "base_currency" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "base_currency" SET DATA TYPE varchar(3) USING "base_currency"::text;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "base_currency" SET DEFAULT 'EUR';--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "google_id" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "country" varchar(2);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "language" varchar(5) DEFAULT 'en' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "focus" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "onboarded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "is_demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_google_id_unique" UNIQUE("google_id");--> statement-breakpoint
DROP TYPE "public"."currency";--> statement-breakpoint
-- Existing users already set themselves up.
UPDATE "users" SET "onboarded_at" = now() WHERE "onboarded_at" IS NULL;