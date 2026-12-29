const isolated = process.argv.includes("--isolated");
if (isolated) {
  if (!process.argv.includes("--mock")) throw Error("Use --mock --isolated");
  const fs = require("node:fs");
  // Allow only preview credentials and public Maps configuration from disk.
  const local = fs.existsSync(".env")
    ? require("dotenv").parse(fs.readFileSync(".env"))
    : {};
  for (const key of [
    "LOCAL_ADMIN_LOGIN",
    "LOCAL_ADMIN_PASSWORD",
    "GOOGLE_MAPS_DEMO_KEY",
    "GOOGLE_MAPS_BROWSER_KEY",
    "GOOGLE_MAPS_MAP_ID",
  ]) {
    if (local[key]) process.env[key] ??= local[key];
  }
  fs.mkdirSync("data/local-v30", { recursive: true });
  const keyFile = "data/local-v30/session.key";
  if (!fs.existsSync(keyFile))
    fs.writeFileSync(
      keyFile,
      require("node:crypto").randomBytes(32).toString("hex"),
      { flag: "wx", mode: 0o600 },
    );
  Object.assign(process.env, {
    QP_ISOLATED: "1",
    SESSION_SECRET: fs.readFileSync(keyFile, "utf8"),
    UPLOAD_DIR: "data/local-v30/images",
    YANDEX_MAPS_KEY: "",
    DEVSMS_API_TOKEN: "",
    SITE_URL: "http://127.0.0.1:3240",
    RESTAURANT_LAT: "",
    RESTAURANT_LNG: "",
  });
} else require("dotenv").config();
process.env.DATABASE_URL = "";
process.env.QP_LISTEN_URL = "";
process.env.DB_ENGINE = "sqlite";
const mock = process.argv.includes("--mock");
const manual = !mock && process.argv.includes("--manual-sms");
process.env.DB_PATH = isolated
  ? "data/local-v30/menu.db"
  : mock
    ? "data/mock-preview.db"
    : "data/preview.db";
process.env.SMS_PROVIDER = mock ? "mock" : "devsms";
process.env.SMS_LIVE_ENABLED = manual ? "1" : "0";
if (manual) {
  process.env.SMS_BUDGET_UZS = "214";
  process.env.SMS_MAX_COST_UZS = "214";
  process.env.SMS_DAILY_LIMIT = "1";
}
process.env.DEMO = isolated ? "0" : "1";
process.env.NODE_ENV = "development";
process.env.TELEGRAM_BOT_TOKEN = "";
process.env.TELEGRAM_CHAT_ID = "";
process.env.PORT = isolated ? "3240" : "3000";
require("./index");
