"use strict";
// Compatible with the running v3.0 server and its schema. No writes outside settings.
const assert = require("node:assert/strict");
const { restaurant } = require("./services/delivery");
const { readProtected } = require("./secure-snapshot");
const { Client } = require("pg");
const { connection } = require("./postgres");
const next = {
  restaurant_lat: String(restaurant.lat),
  restaurant_lng: String(restaurant.lng),
  free_delivery_from: "80000",
};
async function run() {
  require("dotenv").config();
  const [action, file] = process.argv.slice(2);
  assert.ok(["check", "apply", "rollback"].includes(action));
  assert.ok(new URL(process.env.DATABASE_URL).hostname.endsWith(".neon.tech"));
  const backup = readProtected(file);
  const before = Object.fromEntries(
    backup.rows.settings.map((x) => [x.key, x.value]),
  );
  assert.equal(before.restaurant_lat, "");
  assert.equal(before.restaurant_lng, "");
  assert.equal(before.free_delivery_from, "150000");
  const c = new Client(connection());
  try {
    await c.connect();
    await c.query(
      "BEGIN; SET LOCAL search_path TO qaroqchi,pg_catalog; SET LOCAL lock_timeout='3s'",
    );
    const versions = (
      await c.query(
        "SELECT version,checksum FROM schema_migrations ORDER BY version",
      )
    ).rows;
    assert.deepEqual(versions, backup.migrations);
    const read = async () =>
      Object.fromEntries(
        (
          await c.query(
            "SELECT key,value FROM settings WHERE key=ANY($1) FOR UPDATE",
            [[...Object.keys(next), "platform_config"]],
          )
        ).rows.map((x) => [x.key, x.value]),
      );
    const live = await read();
    assert.equal(live.platform_config, before.platform_config);
    const config = JSON.parse(live.platform_config || "{}");
    for (const key of ["restaurantLat", "restaurantLng", "free"])
      assert.ok(!Object.hasOwn(config, key));
    const target = action === "rollback" ? before : next;
    for (const [k, v] of Object.entries(next)) {
      assert.ok(live[k] === v || live[k] === before[k]);
      if (action !== "check" && live[k] !== target[k])
        assert.equal(
          (
            await c.query(
              "UPDATE settings SET value=$1 WHERE key=$2 AND value=$3",
              [target[k], k, live[k]],
            )
          ).rowCount,
          1,
        );
    }
    const after = await read();
    if (action !== "check")
      for (const k of Object.keys(next)) assert.equal(after[k], target[k]);
    await c.query("COMMIT");
    console.log(
      action,
      Object.keys(next).map((k) => [k, after[k]]),
    );
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    await c.end();
  }
}
run().catch((e) => {
  console.error("Settings update stopped", e.code || e.name);
  process.exitCode = 1;
});
