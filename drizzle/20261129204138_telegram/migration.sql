CREATE TYPE "telegram_chat_kind" AS ENUM('group', 'channel');--> statement-breakpoint
CREATE TABLE "telegram_accounts" (
	"user_id" integer PRIMARY KEY,
	"session" text NOT NULL,
	"telegram_user_id" text NOT NULL,
	"name" text NOT NULL,
	"username" text,
	"phone" text,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "telegram_keywords" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "telegram_keywords_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" integer NOT NULL,
	"keyword" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "telegram_keywords_user_id_keyword_unique" UNIQUE("user_id","keyword")
);
--> statement-breakpoint
CREATE TABLE "telegram_monitored_chats" (
	"user_id" integer,
	"chat_id" text,
	"title" text NOT NULL,
	"kind" "telegram_chat_kind" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "telegram_monitored_chats_pkey" PRIMARY KEY("user_id","chat_id")
);
--> statement-breakpoint
ALTER TABLE "telegram_accounts" ADD CONSTRAINT "telegram_accounts_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "telegram_keywords" ADD CONSTRAINT "telegram_keywords_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "telegram_monitored_chats" ADD CONSTRAINT "telegram_monitored_chats_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;