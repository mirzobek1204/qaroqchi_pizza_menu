"use strict";
// Local Windows backup. Plaintext travels only through memory and the child process pipes.
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto"),
  { spawnSync } = require("node:child_process");
const { snapshot, checksum, verify } = require("./pg-migrate");
function protect(data, undo = false) {
  const method = undo ? "Unprotect" : "Protect";
  const script =
    "$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security; $buffer=New-Object IO.MemoryStream;[Console]::OpenStandardInput().CopyTo($buffer);$data=[Security.Cryptography.ProtectedData]::" +
    method +
    "($buffer.ToArray(),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);[Console]::OpenStandardOutput().Write($data,0,$data.Length)";
  const child = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    { windowsHide: true, input: data, maxBuffer: 256 * 1024 * 1024 },
  );
  if (child.status || !child.stdout?.length) throw Error("DPAPI failed");
  return child.stdout;
}
function readProtected(file) {
  const data = JSON.parse(protect(fs.readFileSync(file), true));
  if (data.checksum !== checksum) throw Error("Schema mismatch");
  for (const row of data.rows.media)
    row.content = Buffer.from(row.content.data);
  return data;
}
async function run() {
  require("dotenv").config();
  const { Client } = require("pg"),
    { connection } = require("./postgres");
  if (!new URL(process.env.DATABASE_URL).hostname.endsWith(".neon.tech"))
    throw Error("Unexpected database");
  const c = new Client(connection());
  try {
    await c.connect();
    await c.query(
      "BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL search_path TO qaroqchi,pg_catalog",
    );
    const migrations = (
      await c.query(
        "SELECT version,checksum FROM schema_migrations ORDER BY version",
      )
    ).rows;
    if (
      !["1,2,3,4", "1,2,3,4,5"].includes(
        migrations.map((x) => x.version).join(","),
      )
    )
      throw Error("Unexpected schema");
    const data = await snapshot(c);
    await c.query("ROLLBACK");
    const root = path.resolve("data/backups");
    fs.mkdirSync(root, { recursive: true });
    const file = path.join(root, "qaroqchi-" + Date.now() + ".dpapi");
    fs.writeFileSync(
      file,
      protect(Buffer.from(JSON.stringify({ checksum, migrations, ...data }))),
      { flag: "wx" },
    );
    const restored = readProtected(file);
    verify(data, restored);
    require("node:assert/strict").deepEqual(data.sequences, restored.sequences);
    console.log(
      "Verified",
      path.basename(file),
      crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex"),
      migrations.map((x) => x.version),
      Object.fromEntries(
        Object.entries(data.rows).map(([k, v]) => [k, v.length]),
      ),
    );
  } finally {
    await c.end();
  }
}
if (require.main === module)
  run().catch((e) => {
    console.error("Backup failed", e.code || e.name);
    process.exitCode = 1;
  });
module.exports = { readProtected };
