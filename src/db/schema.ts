import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const employees = sqliteTable("employees", {
  id: integer().primaryKey({ autoIncrement: true }),
  /** Always lowercase. */
  username: text().notNull().unique(),
  name: text().notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  deactivatedAt: integer("deactivated_at", { mode: "timestamp_ms" }),
});

export const sessions = sqliteTable("sessions", {
  /** SHA-256 of the token. The token itself is never stored. */
  tokenHash: text("token_hash").primaryKey(),
  employeeId: integer("employee_id")
    .notNull()
    .references(() => employees.id),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

export const products = sqliteTable("products", {
  id: integer().primaryKey({ autoIncrement: true }),
  /** Always in the stored form: Unicode NFC, upper case. */
  sku: text().notNull().unique(),
  name: text().notNull(),
  unit: text({ enum: ["pcs", "kg", "l", "m"] }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  archivedAt: integer("archived_at", { mode: "timestamp_ms" }),
});

/** Movements are never changed or deleted. */
export const movements = sqliteTable(
  "movements",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    type: text({ enum: ["receipt", "write_off"] }).notNull(),
    /** In thousandths of the product's unit. Always positive. */
    quantity: integer().notNull(),
    comment: text(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    /** Who recorded it. */
    employeeId: integer("employee_id")
      .notNull()
      .references(() => employees.id),
  },
  (table) => [index("movements_product_id_index").on(table.productId)],
);
