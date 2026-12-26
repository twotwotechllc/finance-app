import {
  bigint,
  boolean,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * Money is always stored as integer minor units (cents) in a bigint column,
 * read back as a JS number. Every amount is signed: positive = money in,
 * negative = money out (from the point of view of the account or the user).
 */
const money = (name: string) => bigint(name, { mode: "number" });

/** ISO 4217 code, e.g. "EUR". Validated in the app against Intl.supportedValuesOf("currency"). */
const currencyCol = (name: string) => varchar(name, { length: 3 });

export const accountTypeEnum = pgEnum("account_type", [
  "checking",
  "savings",
  "cash",
  "wallet", // PayPal, Paysera and similar e-money wallets
  "credit_card",
  "loan",
  "investment",
  "other",
]);

export const personEntryKindEnum = pgEnum("person_entry_kind", [
  "lent", // I gave money to them: they owe me more
  "borrowed", // they gave money to me: I owe them more
  "repaid_to_me", // they paid me back: they owe me less
  "repaid_by_me", // I paid them back: I owe them less
]);

// ─── Auth ──────────────────────────────────────────────────────────────────

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  /** Null for accounts that only sign in with Google. */
  passwordHash: text("password_hash"),
  googleId: text("google_id").unique(),
  country: varchar("country", { length: 2 }),
  /** Interface language: "en" or "sq". */
  language: varchar("language", { length: 5 }).notNull().default("en"),
  /** What the user wants to focus on, chosen during setup (e.g. "debt", "save"). */
  focus: text("focus").array().notNull().default([]),
  onboardedAt: timestamp("onboarded_at", { withTimezone: true }),
  /** Demo users are created by "Try the demo" and deleted after a day. */
  isDemo: boolean("is_demo").notNull().default(false),
  baseCurrency: currencyCol("base_currency").notNull().default("EUR"),
  /** Everyone gets 14 days of Pro, no card needed. */
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }).notNull().default(sql`now() + interval '14 days'`),
  /** Paid Pro access lasts until this moment (end of the paid period plus a short grace). Set by Paddle webhooks. */
  proUntil: timestamp("pro_until", { withTimezone: true }),
  paddleCustomerId: text("paddle_customer_id"),
  paddleSubscriptionId: text("paddle_subscription_id"),
  subscriptionStatus: text("subscription_status"),
  /** occurred_at of the last Paddle event applied, so out-of-order webhooks are ignored. */
  paddleEventAt: timestamp("paddle_event_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  // sha256 of the token that sits in the cookie; the raw token is never stored
  id: text("id").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/**
 * Manual exchange-rate overrides: 1 unit of `currency` = `rate` units of the user's base currency.
 * When none is set, the daily market rate from `fx_rates` is used.
 */
export const exchangeRates = pgTable(
  "exchange_rates",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    currency: currencyCol("currency").notNull(),
    rate: numeric("rate", { precision: 18, scale: 8 }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.currency] })],
);

/** Daily market rates, shared by all users: 1 EUR = `rate` units of `currency` on `date`. */
export const fxRates = pgTable(
  "fx_rates",
  {
    date: date("date").notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    rate: numeric("rate", { precision: 24, scale: 10 }).notNull(),
    source: text("source").notNull(),
  },
  (t) => [primaryKey({ columns: [t.date, t.currency] })],
);

// ─── Accounts ──────────────────────────────────────────────────────────────

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    institution: text("institution"),
    type: accountTypeEnum("type").notNull(),
    currency: currencyCol("currency").notNull(),
    /** On-budget accounts feed the envelope budget; off-budget ones are only tracked. */
    onBudget: boolean("on_budget").notNull().default(true),
    closed: boolean("closed").notNull().default(false),
    notes: text("notes"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("accounts_user_idx").on(t.userId)],
);

/** Extra details for debt accounts (loans, mortgages, credit cards). */
export const debtDetails = pgTable("debt_details", {
  accountId: uuid("account_id")
    .primaryKey()
    .references(() => accounts.id, { onDelete: "cascade" }),
  /** Annual interest rate in percent, e.g. 6.5 */
  interestRate: numeric("interest_rate", { precision: 7, scale: 4 }).notNull().default("0"),
  minimumPayment: money("minimum_payment").notNull().default(0),
  originalAmount: money("original_amount"),
  startDate: date("start_date"),
  termMonths: integer("term_months"),
  dueDay: integer("due_day"),
});

// ─── Budget ────────────────────────────────────────────────────────────────

export const categoryGroups = pgTable("category_groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  hidden: boolean("hidden").notNull().default(false),
});

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    groupId: uuid("group_id")
      .notNull()
      .references(() => categoryGroups.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Optional monthly target, in base-currency minor units. */
    monthlyTarget: money("monthly_target"),
    sortOrder: integer("sort_order").notNull().default(0),
    hidden: boolean("hidden").notNull().default(false),
  },
  (t) => [index("categories_user_idx").on(t.userId)],
);

/** Money assigned to an envelope for a month ("YYYY-MM"), in base currency. */
export const budgetAssignments = pgTable(
  "budget_assignments",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    month: text("month").notNull(),
    amount: money("amount").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.categoryId, t.month] }), index("assign_user_idx").on(t.userId)],
);

// ─── People (lent / borrowed) ──────────────────────────────────────────────

export const people = pgTable("people", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const personEntries = pgTable(
  "person_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
    kind: personEntryKindEnum("kind").notNull(),
    date: date("date").notNull(),
    /** Signed: positive = they owe me more, negative = I owe them more / they owe me less. */
    amount: money("amount").notNull(),
    currency: currencyCol("currency").notNull(),
    description: text("description"),
    /** The account transaction that moved the money, if any. */
    transactionId: uuid("transaction_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("person_entries_person_idx").on(t.personId)],
);

// ─── Transactions ──────────────────────────────────────────────────────────

export const imports = pgTable("imports", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  fileName: text("file_name").notNull(),
  format: text("format").notNull(),
  imported: integer("imported").notNull().default(0),
  skipped: integer("skipped").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    payee: text("payee"),
    /** Envelope. Null for transfers between on-budget accounts, income and uncategorized. */
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    /** Income that goes to "Ready to assign". */
    isIncome: boolean("is_income").notNull().default(false),
    /** The balance an account started with; not counted as income in reports. */
    isStartingBalance: boolean("is_starting_balance").notNull().default(false),
    /** Signed amount in the account's currency. */
    amount: money("amount").notNull(),
    /** Signed amount converted to the user's base currency when it was entered. */
    baseAmount: money("base_amount").notNull(),
    memo: text("memo"),
    cleared: boolean("cleared").notNull().default(false),
    /** For transfers: the other side's transaction and account. */
    transferTransactionId: uuid("transfer_transaction_id"),
    transferAccountId: uuid("transfer_account_id"),
    importId: uuid("import_id").references(() => imports.id, { onDelete: "set null" }),
    /** Fingerprint of an imported row, so the same file can be imported twice safely. */
    importHash: text("import_hash"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("tx_user_date_idx").on(t.userId, t.date),
    index("tx_account_idx").on(t.accountId),
    index("tx_category_idx").on(t.categoryId),
    uniqueIndex("tx_import_hash_idx").on(t.accountId, t.importHash),
  ],
);

export type User = typeof users.$inferSelect;
export type Account = typeof accounts.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type CategoryGroup = typeof categoryGroups.$inferSelect;
export type Person = typeof people.$inferSelect;
export type PersonEntry = typeof personEntries.$inferSelect;
export type DebtDetails = typeof debtDetails.$inferSelect;
export type Currency = string;
export type AccountType = (typeof accountTypeEnum.enumValues)[number];
export type PersonEntryKind = (typeof personEntryKindEnum.enumValues)[number];
