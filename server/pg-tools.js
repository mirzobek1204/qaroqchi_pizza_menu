"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync, backup } = require("node:sqlite");
const { randomUUID } = require("node:crypto");
const { open, tables } = require("./postgres");
const { migrate, snapshot, checksum, verify } = require("./pg-migrate");
function localFile(name) {
  const dir = path.resolve("data", "backups");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return path.join(dir, Date.now() + "-" + randomUUID() + "-" + name);
}
async function fromSqlite(file) {
  let copy = ":memory:";
  if (file) {
    if (!fs.existsSync(file)) throw Error("Source missing");
    const source = new DatabaseSync(file, { readOnly: true });
    const original = localFile("source.db");
    try {
      await backup(source, original);
    } finally {
      source.close();
    }
    copy = localFile("migrated.db");
    fs.copyFileSync(original, copy, fs.constants.COPYFILE_EXCL);
    console.log("SQLite backup", path.basename(original));
  }
  // The SQLite upgrader runs only on a new database or a private copy.
  const prev = process.env.DB_PATH;
  process.env.DB_PATH = copy;
  const { db } = require("./sqlite");
  if (prev === undefined) delete process.env.DB_PATH;
  else process.env.DB_PATH = prev;
  try {
    require("./migrate")();
    if (
      db.prepare("pragma integrity_check").get().integrity_check !== "ok" ||
      db.prepare("pragma foreign_key_check").get()
    )
      throw Error("Source integrity");
    const rows = {};
    for (const t of tables)
      if (t !== "media") rows[t] = db.prepare("SELECT * FROM " + t).all();
    rows.media = [];
    if (file) {
      const dir = process.env.UPLOAD_DIR || path.join(__dirname, "uploads");
      if (fs.existsSync(dir))
        for (const name of fs.readdirSync(dir)) {
          if (/^[a-f0-9-]{36}\.webp$/.test(name))
            rows.media.push({
              name,
              content: fs.readFileSync(path.join(dir, name)),
            });
          else if (name !== ".gitkeep") throw Error("Unrecognized upload");
        }
    }
    const sequences = Object.fromEntries(
      db
        .prepare("SELECT name,seq FROM sqlite_sequence")
        .all()
        .map((r) => [r.name + "_id_seq", r.seq]),
    );
    return { rows, sequences };
  } finally {
    db.close();
  }
}
async function dump(db) {
  const data = await db.tx(async (c) => {
    const rows = (
      await c.query("SELECT version FROM schema_migrations ORDER BY version")
    ).rows;
    const version = rows.at(-1)?.version;
    if (![1, 2, 3, 4, 5].includes(version)) throw Error("Unknown schema");
    const live = tables
      .filter(
        (t) =>
          !["archive_entries", "app_content", "app_checks"].includes(t) ||
          version >= 3,
      )
      .filter((t) => version >= 4 || !["bonus_ledger", "expenses"].includes(t))
      .filter((t) => t !== "activity" || version >= 2);
    await c.query("LOCK TABLE " + live.join(",") + " IN SHARE MODE");
    return snapshot(c, live);
  });
  const file = localFile("postgres.backup");
  fs.writeFileSync(file, JSON.stringify({ checksum, ...data }), {
    mode: 0o600,
    flag: "wx",
  });
  verify(data, read(file));
  return file;
}
function read(file) {
  if (file.endsWith(".dpapi"))
    return require("./secure-snapshot").readProtected(file);
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  if (data.checksum !== checksum) throw Error("Schema mismatch");
  for (const row of data.rows.media)
    row.content = Buffer.from(row.content.data);
  return data;
}
async function main() {
  require("dotenv").config();
  const [cmd, arg] = process.argv.slice(2);
  if (!process.env.DATABASE_URL) throw Error("Database configuration missing");
  const preview = arg === "--preview";
  const { db } = open(preview ? "qaroqchi_preview" : undefined);
  try {
    if (cmd === "check") {
      const result = await db.query(
        "SELECT current_setting('server_version_num') AS version",
      );
      console.log("Verified PostgreSQL TLS", result.rows[0].version);
      const config = await db.query(
        "SELECT current_database() AS database, to_regclass($1) AS admins,to_regclass($2) AS migrations",
        [db.schema + ".admins", db.schema + ".schema_migrations"],
      );
      const state = config.rows[0];
      console.log("Database", state.database, "schema", db.schema);
      if (state.migrations)
        console.log(
          "Schema version",
          (
            await db.query(
              "SELECT max(version) AS v FROM " +
                db.schema +
                ".schema_migrations",
            )
          ).rows[0].v,
        );
      if (state.admins)
        console.log(
          "Admin accounts",
          (await db.prepare("SELECT count(*) AS n FROM admins").get()).n,
        );
      else console.log("Admin table unavailable in this schema");
    } else if (cmd === "backup") {
      console.log(
        "Verified snapshot saved in data/backups",
        path.basename(await dump(db)),
      );
    } else if (cmd === "restore") {
      if (!/^qaroqchi_restore_[a-z0-9_]+$/.test(db.schema))
        throw Error("Choose a new restore schema");
      console.log(await migrate(db, read(arg), "restore"));
    } else if (cmd === "import" || cmd === "migrate") {
      const file =
        cmd === "import"
          ? preview
            ? "data/preview.db"
            : process.env.DB_PATH || "data/qaroqchi.db"
          : null;
      const source = await fromSqlite(file);
      const result = await migrate(
        db,
        source,
        file ? (preview ? "preview" : "main") : "fresh",
      );
      console.log("Migration", result);
      if (file && result === "verified") {
        const data = await db.tx((c) => snapshot(c));
        verify(source, data);
        console.log("All rows match", tables.length, "tables");
      }
    } else throw Error("Invalid command");
  } finally {
    await db.close();
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error("Database task failed", e.code || e.name);
    process.exitCode = 1;
  });
module.exports = { fromSqlite, dump, read };
