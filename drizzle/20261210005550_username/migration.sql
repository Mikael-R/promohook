ALTER TABLE "users" ADD COLUMN "username" text;--> statement-breakpoint
UPDATE "users" AS u
SET "username" = picked.username
FROM (
  SELECT id,
    CASE
      WHEN raw IS NULL OR length(raw) < 3 THEN 'user' || id::text
      WHEN row_number() OVER (PARTITION BY raw ORDER BY id) = 1 THEN raw
      ELSE left(raw, 28) || id::text
    END AS username
  FROM (
    SELECT id,
      NULLIF(
        lower(regexp_replace(split_part(COALESCE(email, telegram_username, ''), '@', 1), '[^a-z0-9_]', '', 'g')),
        ''
      ) AS raw
    FROM "users"
  ) AS base
) AS picked
WHERE u.id = picked.id;--> statement-breakpoint
ALTER TABLE "users" DROP CONSTRAINT "users_email_key";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "email";--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_username_key" UNIQUE("username");
