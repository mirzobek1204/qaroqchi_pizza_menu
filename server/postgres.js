"use strict";
const { Pool, types } = require("pg");
const { AsyncLocalStorage } = require("node:async_hooks");

const tables =
  "settings categories products product_sizes promo_codes admins customers customer_sessions customer_otps customer_addresses customer_favorites sessions orders order_items promo_redemptions order_reviews sms_reservations media activity archive_entries app_content app_checks bonus_ledger expenses".split(
    " ",
  );
const refs = new RegExp(
  "\\b(FROM|JOIN|UPDATE|INTO)\\s+(" + tables.join("|") + ")\\b",
  "gi",
);
function connection(value = process.env.DATABASE_URL) {
  const url = URL.parse(value);
  if (!url || !["postgres:", "postgresql:"].includes(url.protocol))
    throw Error("Invalid database configuration");
  // Do not let URL SSL parameters override certificate verification.
  url.search = "";
  return {
    connectionString: url.href,
    ssl:
      process.env.NODE_ENV === "test" &&
      process.env.QP_TEST_PG === "1" &&
      url.hostname === "127.0.0.1"
        ? false
        : { rejectUnauthorized: true },
    enableChannelBinding: true,
    max: 6,
    idleTimeoutMillis: 20000,
    connectionTimeoutMillis: 20000,
    application_name: "qaroqchi-pizza",
    types: {
      getTypeParser(oid, format) {
        if (format !== "binary" && (oid === 20 || oid === 1700))
          return (value) => {
            const n = Number(value);
            if (!Number.isSafeInteger(n))
              throw RangeError("Database integer out of range");
            return n;
          };
        return types.getTypeParser(oid, format);
      },
    },
  };
}
function open(schema = process.env.PG_SCHEMA || "qaroqchi") {
  if (!/^qaroqchi(?:_[a-z0-9_]{1,48})?$/.test(schema))
    throw Error("Invalid schema");
  const pool = new Pool(connection());
  pool.on("error", () => console.error("PostgreSQL connection interrupted"));
  const scope = new AsyncLocalStorage();
  const query = (sql, args) => (scope.getStore() || pool).query(sql, args);
  async function tx(fn) {
    if (scope.getStore()) throw Error("Nested transaction");
    const client = await pool.connect();
    let broken = false;
    try {
      // One transaction-scoped writer per schema preserves the SQLite
      // ordering of order numbers, promotion limits and SMS reservations.
      await client.query(
        "BEGIN; SET LOCAL search_path TO " +
          schema +
          ", pg_catalog; SET LOCAL lock_timeout='15s'; SELECT pg_advisory_xact_lock(hashtext('" +
          schema +
          "'))",
      );
      const value = await scope.run(client, () => fn(client));
      await client.query("COMMIT");
      return value;
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch {
        broken = true;
      }
      throw error;
    } finally {
      client.release(broken);
    }
  }
  // Only static application SQL uses this adapter. Pooling cannot retain a
  // session search_path between transactions, so qualify every table.
  function prepare(statement) {
    let index = 0;
    const sql = statement
      .replace(refs, "$1 " + schema + ".$2")
      .replace(/\?/g, () => "$" + ++index);
    return {
      async all(...args) {
        return (await query(sql, args)).rows;
      },
      async get(...args) {
        return (await query(sql, args)).rows[0];
      },
      async run(...args) {
        const result = await query(sql, args);
        return { changes: result.rowCount };
      },
    };
  }
  async function batch(statements) {
    const results = await query(
      statements.join(";").replace(refs, "$1 " + schema + ".$2"),
    );
    return results.map((result) => result.rows);
  }
  const db = { schema, prepare, query, tx, batch, close: () => pool.end() };
  return { db, tx };
}
module.exports = { open, tables, connection };
