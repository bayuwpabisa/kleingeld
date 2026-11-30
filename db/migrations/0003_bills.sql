CREATE TYPE "public"."bill_kind" AS ENUM('monthly', 'installment');--> statement-breakpoint
CREATE TABLE "bills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"category_id" uuid NOT NULL,
	"kind" "bill_kind" NOT NULL,
	"name" text NOT NULL,
	"amount" bigint NOT NULL,
	"due_day" smallint NOT NULL,
	"first_period" text NOT NULL,
	"total_installments" smallint,
	"paid_before" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bills_amount_positive" CHECK ("bills"."amount" > 0),
	CONSTRAINT "bills_due_day_range" CHECK ("bills"."due_day" between 1 and 31),
	CONSTRAINT "bills_first_period_format" CHECK ("bills"."first_period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "bills_installments" CHECK (("bills"."kind" = 'monthly' and "bills"."total_installments" is null and "bills"."paid_before" = 0)
        or ("bills"."kind" = 'installment' and "bills"."total_installments" is not null
          and "bills"."total_installments" >= 2
          and "bills"."paid_before" >= 0 and "bills"."paid_before" < "bills"."total_installments"))
);
--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "bill_id" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "bill_period" text;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bills_user_id_idx" ON "bills" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_bill_id_bills_id_fk" FOREIGN KEY ("bill_id") REFERENCES "public"."bills"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_bill_period_unique" UNIQUE("bill_id","bill_period");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_bill_link" CHECK (("transactions"."bill_id" is null and "transactions"."bill_period" is null)
        or ("transactions"."bill_id" is not null and "transactions"."bill_period" is not null
          and "transactions"."bill_period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'));