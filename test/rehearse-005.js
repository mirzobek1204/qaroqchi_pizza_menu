"use strict";
// Never resolve a connection string from .env. Keep the entire rehearsal
// inside a rolled back transaction in a disposable, loopback-only cluster.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { createHash, randomBytes } = require("node:crypto");
const { open, tables } = require("../server/postgres");
const {
  snapshot,
  verify,
  load,
  ready,
  migrate,
} = require("../server/pg-migrate");
const { readProtected } = require("../server/secure-snapshot");
async function run(file) {
  const url = new URL(process.env.DATABASE_URL);
  assert.equal(process.env.QP_TEST_PG, "1");
  assert.equal(process.env.NODE_ENV, "test");
  assert.equal(url.hostname, "127.0.0.1");
  assert(file.endsWith(".dpapi"));
  const data = readProtected(file);
  assert.deepEqual(
    data.migrations.map((m) => m.version),
    [1, 2, 3, 4],
  );
  const scripts = data.migrations.map(({ version, checksum }) => {
    const sql = fs
      .readFileSync(
        __dirname + "/../server/migrations/00" + version + ".sql",
        "utf8",
      )
      .replaceAll("\r\n", "\n");
    assert.equal(createHash("sha256").update(sql).digest("hex"), checksum);
    return sql;
  });
  const schema = "qaroqchi_restore_" + randomBytes(12).toString("hex");
  const { db } = open(schema);
  const rollback = new Error("Rehearsal complete");
  try {
    await db
      .tx(async (client) => {
        const txDb = { schema, query: db.query, tx: (fn) => fn(client) };
        await client.query(
          "CREATE SCHEMA " +
            schema +
            "; SET LOCAL search_path TO " +
            schema +
            ",pg_catalog",
        );
        await client.query(
          "CREATE TABLE schema_migrations(version INTEGER PRIMARY KEY, checksum TEXT NOT NULL, origin TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
        );
        for (const [i, sql] of scripts.entries()) {
          await client.query(sql);
          await client.query(
            "INSERT INTO schema_migrations(version,checksum,origin) VALUES($1,$2,'restore')",
            [i + 1, data.migrations[i].checksum],
          );
        }
        await load(client, data);
        const original = await snapshot(client);
        assert.deepEqual(original.sequences, data.sequences);
        assert.equal(await migrate(txDb), "upgraded");
        await ready(txDb);
        const after = await snapshot(client);
        assert.deepEqual(after.sequences, original.sequences);
        // Compare every pre-existing field, allowing only the location patch
        // and the new column defaults introduced in 005.
        const settings = new Map(
          original.rows.settings.map((x) => [x.key, x.value]),
        );
        for (const [k, v] of require("../server/location-upgrade")(
          original.rows.settings,
        ))
          settings.set(k, v);
        original.rows.settings = Array.from(settings, ([key, value]) => ({
          key,
          value,
        }));
        for (const row of original.rows.orders)
          Object.assign(row, {
            distance_meters: null,
            drive_seconds: null,
            prep_minutes: null,
            travel_minutes: null,
            visibility: "visible",
          });
        for (const row of original.rows.customers)
          Object.assign(row, {
            contact_phone: null,
            preferences: "{}",
            recovery_hash: null,
          });
        for (const row of original.rows.customer_addresses)
          Object.assign(row, { entrance: "", label: "" });
        verify(original, after);
        assert.equal(await migrate(txDb), "unchanged");
        verify(after, await snapshot(client));
        throw rollback;
      })
      .catch((err) => {
        if (err !== rollback) throw err;
      });
    assert.equal(
      (await db.query("SELECT 1 FROM pg_namespace WHERE nspname=$1", [schema]))
        .rowCount,
      0,
    );
    console.log(
      "PASS 004 restore, 005 upgrade, sequences, idempotency, rollback",
      tables.length,
      "tables",
    );
  } finally {
    await db.close();
  }
}
run(process.argv[2]).catch((e) => {
  console.error(
    "Rehearsal failed",
    e.code || e.name,
    e.stack?.match(/rehearse-005.js:\d+/)?.[0],
  );
  process.exitCode = 1;
});
