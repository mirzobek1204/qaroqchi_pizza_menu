"use strict";
// Run on an isolated PostgreSQL cluster with a sibling 3.0 bridge checkout.
const assert = require("node:assert/strict");
const path = require("node:path");
assert.equal(process.env.NODE_ENV, "test");
assert.equal(process.env.QP_TEST_PG, "1");
assert.equal(new URL(process.env.DATABASE_URL).hostname, "127.0.0.1");
const old = path.resolve(process.argv[2]);
const start = require(path.join(old, "test/fixture.js"));
const { prepare } = require(path.join(old, "server/release-v27.js"));
// Mirror the hard-coded Render schema name into our disposable test schema.
function checkHistory(db) {
  return prepare(
    {
      ...db,
      schema: "qaroqchi",
      query: (sql, ...args) =>
        db.query(sql.replaceAll("qaroqchi.", db.schema + "."), ...args),
    },
    { NODE_ENV: "production", RENDER_SERVICE_ID: "srv-dcp4u0cipgvc739jitu0" },
  );
}
const v30 = require(path.join(old, "server/pg-migrate.js"));
const v31 = require("../server/pg-migrate");
async function test() {
  const app = await start(),
    db = app.db;
  try {
    assert.match(db.schema, /^qaroqchi_qa_/);
    async function canServe() {
      await checkHistory(db);
      await v30.ready(db);
      const res = await fetch(app.url + "/api/menu");
      assert.equal(res.status, 200);
      const menu = await res.json();
      assert.ok(menu.restaurant);
      return menu;
    }
    const menu = await canServe();
    await assert.rejects(v31.ready(db));
    assert.equal(await v31.migrate(db), "upgraded");
    await v31.ready(db);
    assert.equal(await v31.migrate(db), "unchanged");
    const next = await canServe();
    assert.deepEqual(next.categories, menu.categories);
    const table = db.schema + ".schema_migrations";
    const {
      rows: [{ checksum }],
    } = await db.query("SELECT checksum FROM " + table + " WHERE version=5");
    await db.query(
      "UPDATE " + table + " SET checksum='different' WHERE version=5",
    );
    await assert.rejects(checkHistory(db), /Unexpected/);
    await db.query("UPDATE " + table + " SET checksum=$1 WHERE version=5", [
      checksum,
    ]);
    await v31.ready(db);
    console.log(
      "PASS 004 -> 005 twice, 3.0 startup and menu on both, wrong checksum refused",
    );
  } finally {
    await app.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
