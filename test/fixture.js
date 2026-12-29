const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const base = path.resolve(__dirname, "../qa");
fs.mkdirSync(base, { recursive: true });
const temp = fs.mkdtempSync(path.join(base, "isolated-"));
const postgres = process.env.QP_TEST_PG === "1";
if (postgres && URL.parse(process.env.DATABASE_URL)?.hostname !== "127.0.0.1")
  throw Error("Use isolated PostgreSQL on 127.0.0.1");
if (postgres && !process.env.DATABASE_URL)
  throw Error("DATABASE_URL required for PostgreSQL tests");
const schema = "qaroqchi_qa_" + randomBytes(12).toString("hex");
Object.assign(process.env, {
  DATABASE_URL: postgres ? process.env.DATABASE_URL : "",
  DB_ENGINE: postgres ? "postgres" : "sqlite",
  PG_SCHEMA: schema,
  QP_LISTEN_URL:
    postgres && process.env.QP_TEST_RELAY === "1"
      ? process.env.DATABASE_URL
      : "",
  SESSION_SECRET: randomBytes(32).toString("hex"),
  DB_PATH: path.join(temp, "test.db"),
  UPLOAD_DIR: path.join(temp, "images"),
  NODE_ENV: "test",
  QP_LEGACY_FIXTURE: process.env.QP_STRICT_TEST === "1" ? "" : "1",
  GOOGLE_ROUTES_SERVER_KEY: "",
  GOOGLE_GEOCODING_SERVER_KEY: "",
  DEVSMS_API_TOKEN: "",
  DEVSMS_SERVICE_NAME: "Qaroqchi Pizza",
  SMS_PROVIDER: "mock",
  SMS_LIVE_ENABLED: "0",
  SMS_DAILY_LIMIT: "0",
  YANDEX_MAPS_KEY: "",
  GOOGLE_MAPS_BROWSER_KEY: "",
  GOOGLE_MAPS_DEMO_KEY: "",
  RESTAURANT_LAT: "",
  RESTAURANT_LNG: "",
  SITE_URL: "http://localhost:3000",
  TELEGRAM_BOT_TOKEN: "",
  TELEGRAM_CHAT_ID: "",
  DEMO: "0",
});
const app = require("../server/index");
const { db, nowIso } = require("../server/db");
const auth = require("../server/services/auth");
async function start() {
  if (postgres) {
    const { fromSqlite } = require("../server/pg-tools");
    const { migrate } = require("../server/pg-migrate");
    if (
      db.schema !== schema ||
      (await migrate(db, await fromSqlite())) !== "verified"
    )
      throw Error("Test schema must be new");
  }
  const credentials = {
    username: "tester",
    password: randomBytes(22).toString("hex"),
  };
  const salt = auth.token(),
    key = await auth.derive(credentials.password, salt);
  await db
    .prepare(
      "INSERT INTO admins(username,password_hash,created_at) VALUES(?,?,?)",
    )
    .run(credentials.username, salt + ":" + key.toString("hex"), nowIso());
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  return {
    db,
    credentials,
    server,
    url: "http://127.0.0.1:" + server.address().port,
    async close() {
      server.close();
      server.closeAllConnections();
      try {
        if (postgres && db.schema === schema)
          await db.query("DROP SCHEMA " + schema + " CASCADE");
      } finally {
        await db.close();
      }
    },
  };
}
module.exports = start;
