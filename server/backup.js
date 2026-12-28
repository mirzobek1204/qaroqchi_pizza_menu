require("dotenv").config();
if (process.env.DATABASE_URL && !process.argv.includes("--preview")) {
  const { db } = require("./postgres").open();
  require("./pg-tools")
    .dump(db)
    .then((f) => console.log("Backup saved", require("path").basename(f)))
    .catch((e) => {
      console.error("Backup failed", e.code || e.name);
      process.exitCode = 1;
    })
    .finally(() => db.close());
} else {
  if (process.argv.includes("--preview"))
    process.env.DB_PATH = process.argv.includes("--mock")
      ? "data/mock-preview.db"
      : "data/preview.db";
  const { backup } = require("node:sqlite");
  const { db, DB_PATH } = require("./sqlite");
  const file = DB_PATH + "." + Date.now() + ".backup";
  backup(db, file).then(() => console.log("Nusxa tayyor", file));
}
