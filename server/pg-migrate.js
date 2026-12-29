"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { tables } = require("./postgres");
const sql = fs
  .readFileSync(path.join(__dirname, "migrations/001.sql"), "utf8")
  .replaceAll("\r\n", "\n");
const checksum = createHash("sha256").update(sql).digest("hex");
const v2 = fs
  .readFileSync(path.join(__dirname, "migrations/002.sql"), "utf8")
  .replaceAll("\r\n", "\n");
const secondChecksum = createHash("sha256").update(v2).digest("hex");
const v3 = fs
  .readFileSync(path.join(__dirname, "migrations/003.sql"), "utf8")
  .replaceAll("\r\n", "\n");
const thirdChecksum = createHash("sha256").update(v3).digest("hex");
const v4 = fs
  .readFileSync(path.join(__dirname, "migrations/004.sql"), "utf8")
  .replaceAll("\r\n", "\n");
const fourthChecksum = createHash("sha256").update(v4).digest("hex");
const v5 = fs
  .readFileSync(path.join(__dirname, "migrations/005.sql"), "utf8")
  .replaceAll("\r\n", "\n");
const fifthChecksum = createHash("sha256").update(v5).digest("hex");
async function upgrade(client, origin) {
  await upgradeV4(client, origin);
  const row = (
    await client.query("SELECT checksum FROM schema_migrations WHERE version=5")
  ).rows[0];
  if (row) {
    check(row.checksum === fifthChecksum);
    return "unchanged";
  }
  await client.query(v5);
  if (
    (await client.query("SELECT 1 FROM schema_migrations WHERE version=1"))
      .rowCount
  ) {
    const rows = (await client.query("SELECT key,value FROM settings")).rows;
    for (const pair of require("./location-upgrade")(rows))
      await client.query(
        "INSERT INTO settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        pair,
      );
  }
  await client.query(
    "INSERT INTO schema_migrations(version,checksum,origin) VALUES(5,$1,$2)",
    [fifthChecksum, origin],
  );
  return "upgraded";
}
async function upgradeV4(client, origin) {
  await upgradeV3(client, origin);
  const row = (
    await client.query("SELECT checksum FROM schema_migrations WHERE version=4")
  ).rows[0];
  if (row) {
    check(row.checksum === fourthChecksum);
    return "unchanged";
  }
  await client.query(v4);
  await client.query(
    "INSERT INTO schema_migrations(version,checksum,origin) VALUES(4,$1,$2)",
    [fourthChecksum, origin],
  );
  return "upgraded";
}
async function upgradeV3(client, origin) {
  await upgradeV2(client, origin);
  const row = (
    await client.query("SELECT checksum FROM schema_migrations WHERE version=3")
  ).rows[0];
  if (row) {
    check(row.checksum === thirdChecksum);
    return "unchanged";
  }
  await client.query(v3);
  await client.query(
    "INSERT INTO schema_migrations(version,checksum,origin) VALUES(3,$1,$2)",
    [thirdChecksum, origin],
  );
  return "upgraded";
}
async function upgradeV2(client, origin) {
  const row = (
    await client.query("SELECT checksum FROM schema_migrations WHERE version=2")
  ).rows[0];
  if (row) {
    check(row.checksum === secondChecksum);
    return "unchanged";
  }
  await client.query(v2);
  await client.query(
    "INSERT INTO schema_migrations(version,checksum,origin) VALUES(2,$1,$2)",
    [secondChecksum, origin],
  );
  return "upgraded";
}
function check(ok) {
  if (!ok) throw Error("Migration verification failed");
}
async function snapshot(client, live = tables) {
  const result = await client.query(
    live.map((t) => "SELECT * FROM " + t).join(";"),
  );
  const rows = Object.fromEntries(
    tables.map((t) => [
      t,
      live.includes(t) ? result[live.indexOf(t)].rows : [],
    ]),
  );
  const sequences = await client.query(
    "SELECT sequencename,last_value FROM pg_sequences WHERE schemaname=current_schema()",
  );
  return {
    rows,
    sequences: Object.fromEntries(
      sequences.rows.map((r) => [r.sequencename, r.last_value]),
    ),
  };
}
function normalized(rows) {
  return rows
    .map((row) =>
      JSON.stringify(
        Object.keys(row)
          .sort()
          .map((k) => [k, row[k]]),
      ),
    )
    .sort();
}
function verify(expected, actual) {
  for (const t of tables) {
    const a = normalized(expected.rows[t] || []),
      b = normalized(actual.rows[t] || []);
    check(a.length === b.length && a.every((v, i) => v === b[i]));
  }
}
async function load(client, source) {
  for (const t of tables) {
    const rows = source.rows[t];
    for (let i = 0; i < rows.length; i += 250) {
      const values = [];
      const columns = Object.keys(rows[i]);
      check(columns.every((c) => /^[a-z_]+$/.test(c)));
      const list = rows
        .slice(i, i + 250)
        .map(
          (r) =>
            "(" + columns.map((c) => "$" + values.push(r[c])).join(",") + ")",
        );
      await client.query(
        "INSERT INTO " +
          t +
          " (" +
          columns.join(",") +
          ") VALUES " +
          list.join(","),
        values,
      );
    }
  }
  const seq = [];
  for (const t of tables) {
    if (
      !sql.includes("CREATE TABLE " + t + " (") ||
      !sql
        .split("CREATE TABLE " + t + " (")[1]
        .split(";")[0]
        .includes("AS IDENTITY")
    )
      continue;
    const name = t + "_id_seq";
    let high = source.sequences[name] || 0;
    for (const row of source.rows[t]) high = Math.max(high, row.id);
    check(Number.isSafeInteger(high));
    if (high) seq.push("SELECT setval('" + name + "'," + high + ",true)");
  }
  if (seq.length) await client.query(seq.join(";"));
  verify(source, await snapshot(client));
}
async function migrate(db, source, origin = "fresh") {
  return db.tx(async (client) => {
    const exists = (
      await client.query("SELECT 1 FROM pg_namespace WHERE nspname=$1", [
        db.schema,
      ])
    ).rowCount;
    if (exists) {
      const row = (
        await client.query(
          "SELECT * FROM " + db.schema + ".schema_migrations WHERE version=1",
        )
      ).rows[0];
      check(row?.checksum === checksum);
      if (
        source &&
        origin !== "fresh" &&
        (origin !== row.origin || origin === "restore")
      )
        throw Error("Target schema already initialized");
      return upgrade(client, origin);
    }
    if (!source) throw Error("Missing source");
    await client.query(
      "CREATE SCHEMA " +
        db.schema +
        "; SET LOCAL search_path TO " +
        db.schema +
        ", pg_catalog; " +
        sql,
    );
    await client.query(
      "CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, checksum TEXT NOT NULL, origin TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
    );
    await upgrade(client, origin);
    for (const table of [
      "activity",
      "archive_entries",
      "app_content",
      "app_checks",
      "bonus_ledger",
      "expenses",
    ])
      source.rows[table] ??= [];
    // Older private backups lack the additive columns.
    for (const [name, defaults] of Object.entries({
      promo_codes: { banner: "", announce: 1, revision: 1 },
      products: { bundle: null },
      product_sizes: { unit_cost: null },
      order_items: { cost: null, variant: null, components: null },
      customers: {
        contact_phone: null,
        preferences: "{}",
        recovery_hash: null,
      },
      customer_addresses: { label: "", entrance: "" },
      orders: {
        distance_meters: null,
        drive_seconds: null,
        prep_minutes: null,
        travel_minutes: null,
        visibility: "visible",
        bonus_used: 0,
        refunded: 0,
        reward: 0,
        reward_days: 0,
      },
    })) {
      source.rows[name] = source.rows[name].map((row) => ({
        ...defaults,
        ...row,
      }));
    }
    await load(client, source);
    await client.query(
      "INSERT INTO schema_migrations(version,checksum,origin) VALUES (1,$1,$2)",
      [checksum, origin],
    );
    return "verified";
  });
}
async function ready(db) {
  const row = (
    await db.query(
      "SELECT checksum FROM " +
        db.schema +
        ".schema_migrations WHERE version=1",
    )
  ).rows[0];
  check(row?.checksum === checksum);
  const second = await db.query(
    "SELECT checksum FROM " + db.schema + ".schema_migrations WHERE version=2",
  );
  check(second.rows[0]?.checksum === secondChecksum);
  const third = await db.query(
    "SELECT checksum FROM " + db.schema + ".schema_migrations WHERE version=3",
  );
  check(third.rows[0]?.checksum === thirdChecksum);
  const fourth = await db.query(
    "SELECT checksum FROM " + db.schema + ".schema_migrations WHERE version=4",
  );
  check(fourth.rows[0]?.checksum === fourthChecksum);
  const fifth = await db.query(
    "SELECT checksum FROM " + db.schema + ".schema_migrations WHERE version=5",
  );
  check(fifth.rows[0]?.checksum === fifthChecksum);
}
module.exports = { snapshot, verify, migrate, ready, checksum, load };
