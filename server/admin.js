require("dotenv").config();
if (process.argv.includes("--preview")) {
  process.env.DB_PATH = "data/preview.db";
  process.env.DEMO = "1";
}
const { db, nowIso } = require("./db");
const { derive, token } = require("./services/auth");
require("./migrate")();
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
    const result = db
      .prepare(
        "INSERT OR IGNORE INTO admins(username,password_hash,created_at) VALUES(?,?,?)",
      )
      .run(name, salt + ":" + key.toString("hex"), nowIso());
    console.log(result.changes ? "\nAdmin yaratildi" : "\nBu login band");
  });
});
