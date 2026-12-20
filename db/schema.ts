import { relations, sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { BILL_KINDS } from "../schemas/bill";
import { TRANSACTION_TYPES } from "../schemas/transaction";

// Column names are camelCase here and snake_case in Postgres
// (`casing: "snake_case"` in db/index.ts and drizzle.config.ts).

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

// The values live in schemas/ so the browser can use them without Drizzle.
export const transactionType = pgEnum("transaction_type", TRANSACTION_TYPES);
export const billKind = pgEnum("bill_kind", BILL_KINDS);

// "YYYY-MM", the month a bill payment is for.
const MONTH_PATTERN = "^[0-9]{4}-(0[1-9]|1[0-2])$";

// Core user fields of Better Auth, so its Drizzle adapter (usePlural) can use
// this table as is.
export const users = pgTable("users", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  ...timestamps,
});

// Better Auth's core tables (sessions, accounts, verifications). The columns
// follow its schema in better-auth 1.7; ids are strings that it generates.
export const sessions = pgTable(
  "sessions",
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text().notNull().unique(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ipAddress: text(),
    userAgent: text(),
    ...timestamps,
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

// One row per sign-in method of a user (Google, GitHub).
export const accounts = pgTable(
  "accounts",
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text().notNull(),
    providerId: text().notNull(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    ...timestamps,
  },
  (t) => [index("accounts_user_id_idx").on(t.userId)],
);

// Short-lived values, such as the OAuth state during a sign-in.
export const verifications = pgTable(
  "verifications",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

// Every user gets their own copy of the default categories (isDefault), so
// editing and deleting work the same for default and custom ones.
export const categories = pgTable(
  "categories",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    type: transactionType().notNull(),
    // A lucide-react icon name, e.g. "utensils".
    icon: text().notNull(),
    isDefault: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [
    unique("categories_user_type_name_unique").on(t.userId, t.type, t.name),
  ],
);

// A bill due every month, or an installment with a fixed number of payments.
// Nothing is paid automatically: marking a month paid creates a transaction
// that points back here (`transactions.billId` + `billPeriod`). The data
// access makes sure the category is the user's own and an expense category.
export const bills = pgTable(
  "bills",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // RESTRICT, like transactions: a payment needs the bill's category.
    categoryId: uuid()
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    kind: billKind().notNull(),
    name: text().notNull(),
    // Whole rupiah per month, always positive.
    amount: bigint({ mode: "number" }).notNull(),
    // Day of the month; in a shorter month the last day.
    dueDay: smallint().notNull(),
    // The first month ("YYYY-MM") the bill is due.
    firstPeriod: text().notNull(),
    // Installments only: how many in all, and how many were paid before the
    // bill was added here.
    totalInstallments: smallint(),
    paidBefore: smallint().notNull().default(0),
    ...timestamps,
  },
  (t) => [
    check("bills_amount_positive", sql`${t.amount} > 0`),
    check("bills_due_day_range", sql`${t.dueDay} between 1 and 31`),
    check(
      "bills_first_period_format",
      sql`${t.firstPeriod} ~ ${sql.raw(`'${MONTH_PATTERN}'`)}`,
    ),
    check(
      "bills_installments",
      sql`(${t.kind} = 'monthly' and ${t.totalInstallments} is null and ${t.paidBefore} = 0)
        or (${t.kind} = 'installment' and ${t.totalInstallments} is not null
          and ${t.totalInstallments} >= 2
          and ${t.paidBefore} >= 0 and ${t.paidBefore} < ${t.totalInstallments})`,
    ),
    index("bills_user_id_idx").on(t.userId),
  ],
);

export const transactions = pgTable(
  "transactions",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // RESTRICT: a category that still has transactions cannot be deleted.
    categoryId: uuid()
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    type: transactionType().notNull(),
    // Whole rupiah, always positive; `type` says which way the money went.
    amount: bigint({ mode: "number" }).notNull(),
    // Calendar date without a time zone, as "YYYY-MM-DD".
    date: date({ mode: "string" }).notNull(),
    note: text(),
    // Set when the transaction pays a bill: which bill, for which month
    // ("YYYY-MM"). Deleting the transaction makes that month unpaid again.
    // A bill that still has payments cannot be deleted; the data access
    // clears these two columns first.
    billId: uuid().references(() => bills.id),
    billPeriod: text(),
    ...timestamps,
  },
  (t) => [
    check("transactions_amount_positive", sql`${t.amount} > 0`),
    check(
      "transactions_bill_link",
      sql`(${t.billId} is null and ${t.billPeriod} is null)
        or (${t.billId} is not null and ${t.billPeriod} is not null
          and ${t.billPeriod} ~ ${sql.raw(`'${MONTH_PATTERN}'`)})`,
    ),
    // One payment per month of a bill. Also the index for a bill's payments.
    unique("transactions_bill_period_unique").on(t.billId, t.billPeriod),
    index("transactions_user_date_idx").on(t.userId, t.date),
    index("transactions_user_category_date_idx").on(
      t.userId,
      t.categoryId,
      t.date,
    ),
  ],
);

// One monthly limit per category, the same every month until it is changed.
// The data access makes sure the category is the user's own and an expense
// category; the database does not check that.
export const budgets = pgTable(
  "budgets",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // CASCADE: deleting a category (the demo reset does) removes its budget.
    categoryId: uuid()
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    // Whole rupiah per month, always positive.
    amount: bigint({ mode: "number" }).notNull(),
    ...timestamps,
  },
  (t) => [
    check("budgets_amount_positive", sql`${t.amount} > 0`),
    // Also the index for a user's budgets (user_id comes first).
    unique("budgets_user_category_unique").on(t.userId, t.categoryId),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(sessions),
  accounts: many(accounts),
  categories: many(categories),
  transactions: many(transactions),
  budgets: many(budgets),
  bills: many(bills),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, { fields: [accounts.userId], references: [users.id] }),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  user: one(users, { fields: [categories.userId], references: [users.id] }),
  transactions: many(transactions),
  budgets: many(budgets),
  bills: many(bills),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
  user: one(users, { fields: [transactions.userId], references: [users.id] }),
  category: one(categories, {
    fields: [transactions.categoryId],
    references: [categories.id],
  }),
  bill: one(bills, { fields: [transactions.billId], references: [bills.id] }),
}));

export const billsRelations = relations(bills, ({ one, many }) => ({
  user: one(users, { fields: [bills.userId], references: [users.id] }),
  category: one(categories, {
    fields: [bills.categoryId],
    references: [categories.id],
  }),
  payments: many(transactions),
}));

export const budgetsRelations = relations(budgets, ({ one }) => ({
  user: one(users, { fields: [budgets.userId], references: [users.id] }),
  category: one(categories, {
    fields: [budgets.categoryId],
    references: [categories.id],
  }),
}));

export type User = typeof users.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type Budget = typeof budgets.$inferSelect;
export type NewBudget = typeof budgets.$inferInsert;
export type Bill = typeof bills.$inferSelect;
export type NewBill = typeof bills.$inferInsert;
export type TransactionType = (typeof transactionType.enumValues)[number];
