"use strict";
const { ready, migrate } = require("./pg-migrate");

// One release, one existing service. Never provision an empty database at startup.
async function prepare(db, env = process.env) {
  if (
    env.NODE_ENV !== "production" ||
    env.RENDER_SERVICE_ID !== "srv-dcp4u0cipgvc739jitu0" ||
    db.schema !== "qaroqchi"
  )
    return ready(db);
  const { rows } = await db.query(
    "SELECT version FROM qaroqchi.schema_migrations ORDER BY version",
  );
  const versions = rows.map((r) => r.version).join(",");
  if (versions === "1,2") {
    const { dump } = require("./pg-tools");
    await dump(db);
    console.log("V2.7 preflight: private temporary snapshot verified");
    // Both previous checksums are validated under the schema writer lock.
    // No seed data, SQL from requests or later migration versions are accepted.
    const result = await migrate(db, null, "render-v27");
    console.log("V2.7 schema", result);
  } else if (versions !== "1,2,3") {
    throw Error("Unexpected schema history");
  }
  await ready(db);
  const initial = env.QP_INITIAL_ADMIN_SCRYPT;
  if (initial && initial !== "disabled") {
    if (!/^[a-zA-Z0-9_.-]{3,40}:[0-9a-f]{64}:[0-9a-f]{128}$/.test(initial))
      throw Error("Invalid initial account configuration");
    const [name, salt, key] = initial.split(":");
    await db.tx(async (c) => {
      await c.query("LOCK TABLE admins IN SHARE ROW EXCLUSIVE MODE");
      const result = await c.query(
        "INSERT INTO admins(username,password_hash,created_at) SELECT $1::text,$2::text,$3::text WHERE NOT EXISTS (SELECT 1 FROM admins)",
        [name, salt + ":" + key, new Date().toISOString()],
      );
      if (result.rowCount) console.log("V2.7 first admin provisioned");
    });
  }
  const state = await db
    .prepare(
      "SELECT count(*) AS accounts, count(*) FILTER (WHERE password_hash ~ '^[^:]+:[0-9a-fA-F]{128}$') AS configured FROM admins",
    )
    .get();
  console.log(
    "V2.7 database ready. Admin accounts",
    state.accounts,
    "configured",
    state.configured,
  );
  await require("./services/catalog").catalog();
  await require("./services/orders").orders(null, { page: 1, feed: true });
  console.log("V2.7 admin catalog and orders queries passed");
}
module.exports = { prepare };
