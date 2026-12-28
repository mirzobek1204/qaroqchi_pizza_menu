require("dotenv").config();
process.env.DATABASE_URL = "";
process.env.DB_ENGINE = "sqlite";
const mock = process.argv.includes("--mock");
const manual = !mock && process.argv.includes("--manual-sms");
process.env.DB_PATH = mock ? "data/mock-preview.db" : "data/preview.db";
process.env.SMS_PROVIDER = mock ? "mock" : "devsms";
process.env.SMS_LIVE_ENABLED = manual ? "1" : "0";
if (manual) {
  process.env.SMS_BUDGET_UZS = "214";
  process.env.SMS_MAX_COST_UZS = "214";
  process.env.SMS_DAILY_LIMIT = "1";
}
process.env.DEMO = "1";
process.env.NODE_ENV = "development";
process.env.TELEGRAM_BOT_TOKEN = "";
process.env.TELEGRAM_CHAT_ID = "";
process.env.PORT = "3000";
require("./index");
if (process.env.DEMO === "1") {
  const { db, nowIso } = require("./db");
  db.prepare(
    `INSERT OR IGNORE INTO promo_codes
    (code,type,value,min_subtotal,max_discount,max_uses,per_customer_limit,public_announcement,title,description,is_active,paused,archived,created_at)
    VALUES('PIZZA20','percent',20,80000,40000,0,0,1,'PIZZA20 — issiq chegirma','80 000 so‘mdan yuqori buyurtmaga 20% chegirma.',1,0,0,?)`,
  ).run(nowIso());
}
