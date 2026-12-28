const isolated = process.argv.includes("--isolated");
if (isolated) {
  if (!process.argv.includes("--preview") || !process.argv.includes("--mock"))
    throw Error("Use --preview --mock --isolated");
} else require("dotenv").config();
if (process.argv.includes("--preview")) {
  process.env.DATABASE_URL = "";
  process.env.DB_ENGINE = "sqlite";
  process.env.DB_PATH = isolated
    ? "data/local-v25/menu.db"
    : process.argv.includes("--mock")
      ? "data/mock-preview.db"
      : "data/preview.db";
  process.env.DEMO = "1";
}
const { db, nowIso } = require("./db");
const { derive, token } = require("./services/auth");
if (!db.schema) require("./migrate")();
const rl = require("node:readline").createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: true,
});
rl.question("Login: ", (name) => {
  process.stdout.write("Yangi parol (kamida 12 belgi): ");
  rl._writeToOutput = () => {};
  rl.question("", async (password) => {
    rl.close();
    if (
      !/^[a-zA-Z0-9_.-]{3,40}$/.test(name) ||
      password.length < 12 ||
      password.length > 256
    )
      throw Error("Login yoki parol uzunligini tekshiring");
    const salt = token();
    const key = await derive(password, salt);
    const result = await db
      .prepare(
        "INSERT INTO admins(username,password_hash,created_at) VALUES(?,?,?) ON CONFLICT DO NOTHING",
      )
      .run(name, salt + ":" + key.toString("hex"), nowIso());
    await db.close();
    console.log(result.changes ? "\nAdmin yaratildi" : "\nBu login band");
  });
});
