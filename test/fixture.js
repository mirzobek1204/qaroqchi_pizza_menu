const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const base = path.resolve(__dirname, "../qa");
fs.mkdirSync(base, { recursive: true });
const temp = fs.mkdtempSync(path.join(base, "isolated-"));
Object.assign(process.env, {
  DB_PATH: path.join(temp, "test.db"),
  UPLOAD_DIR: path.join(temp, "images"),
  NODE_ENV: "test",
  TELEGRAM_BOT_TOKEN: "",
  TELEGRAM_CHAT_ID: "",
  DEMO: "0",
});
const app = require("../server/index");
const { db, nowIso } = require("../server/db");
const auth = require("../server/services/auth");
async function start() {
  const credentials = {
    username: "tester",
    password: randomBytes(22).toString("hex"),
  };
  const salt = auth.token(),
    key = await auth.derive(credentials.password, salt);
  db.prepare(
    "INSERT INTO admins(username,password_hash,created_at) VALUES(?,?,?)",
  ).run(credentials.username, salt + ":" + key.toString("hex"), nowIso());
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  return {
    db,
    credentials,
    url: "http://127.0.0.1:" + server.address().port,
    close() {
      server.close();
      server.closeAllConnections();
      db.close();
    },
  };
}
module.exports = start;
