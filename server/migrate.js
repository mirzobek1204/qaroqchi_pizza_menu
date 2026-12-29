const store = require("./sqlite");
const { db } = store;
module.exports = function migrate() {
  store.init();
  if (
    !db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='archive_entries'",
      )
      .get()
  )
    store.tx(() =>
      db.exec(
        require("node:fs").readFileSync(
          require("node:path").join(__dirname, "migrations/003.sql"),
          "utf8",
        ),
      ),
    );
  store.tx(() => {
    const has = (k) => db.prepare("SELECT 1 FROM settings WHERE key=?").get(k);
    if (!has("platform_v2")) {
      db.exec(`
 ALTER TABLE products ADD COLUMN stop_until INTEGER;
 ALTER TABLE products ADD COLUMN sample INTEGER DEFAULT 0 NOT NULL;
 ALTER TABLE orders ADD COLUMN owner TEXT;
 ALTER TABLE orders ADD COLUMN request_key TEXT;
 ALTER TABLE orders ADD COLUMN digest TEXT;
 ALTER TABLE orders ADD COLUMN mode TEXT DEFAULT 'delivery';
 ALTER TABLE orders ADD COLUMN ready INTEGER DEFAULT 0;
 CREATE UNIQUE INDEX attempts ON orders(owner,request_key);
 CREATE TABLE sessions(hash TEXT PRIMARY KEY,admin INTEGER REFERENCES admins(id),expires INTEGER NOT NULL);
 `);
      require("./seed").samples.forEach(([, name, description, image]) =>
        db
          .prepare(
            "UPDATE products SET sample=1 WHERE name=? AND description=? AND image_path=?",
          )
          .run(name, description, image),
      );
      store.seedSetting("platform_v2", "1");
    }
    if (has("official_2026")) return;
    db.exec(
      "ALTER TABLE orders ADD COLUMN entrance TEXT; ALTER TABLE products ADD COLUMN ingredients TEXT DEFAULT ''; CREATE INDEX guest_orders ON orders(owner,id);",
    );
    const ids = [
      "Pitsa",
      "Doner",
      "Burger",
      "Hot Dog",
      "Lavash",
      "Extras",
      "Ichimliklar",
    ].map((name, i) => store.seedCategory(name, null, i));
    require("./menu.json").forEach((p, i) => {
      const categoryId = ids[p.category];
      if (store.seedProduct({ ...p, categoryId, sortOrder: i + 1 })) {
        db.prepare(
          "UPDATE products SET ingredients=description,description='' WHERE category_id=? AND name=?",
        ).run(categoryId, p.name);
      }
    });
    store.seedSetting("official_2026", "1");
  });
  // SQLite cannot alter a CHECK constraint in place. Preserve IDs, all
  // legacy columns and references from promo_redemptions in one transaction.
  const promoSql = db
    .prepare(
      "SELECT sql FROM sqlite_schema WHERE type='table' AND name='promo_codes'",
    )
    .get().sql;
  if (!promoSql.includes("'fixed'")) {
    const next = promoSql.replace(
      /'percent',\s*'free_delivery'/,
      "'percent','fixed','free_delivery'",
    );
    if (next === promoSql) throw Error("Unknown promo_codes constraint");
    db.exec("PRAGMA foreign_keys=OFF");
    try {
      store.tx(() => {
        const indexes = db
          .prepare(
            "SELECT sql FROM sqlite_schema WHERE tbl_name='promo_codes' AND type IN ('index','trigger') AND sql IS NOT NULL",
          )
          .all();
        db.exec(next.replace(/\bpromo_codes\b/, "promo_codes_v23"));
        db.exec(
          "INSERT INTO promo_codes_v23 SELECT * FROM promo_codes; DROP TABLE promo_codes; ALTER TABLE promo_codes_v23 RENAME TO promo_codes;",
        );
        for (const row of indexes) db.exec(row.sql);
        if (db.prepare("PRAGMA foreign_key_check").get())
          throw Error("Invalid reference after promo migration");
      });
    } finally {
      db.exec("PRAGMA foreign_keys=ON");
    }
  }
  store.tx(() => {
    const hasColumn = (table, column) =>
      db
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .some((x) => x.name === column);
    for (const column of ["apartment", "landmark"])
      if (!hasColumn("orders", column))
        db.exec(`ALTER TABLE orders ADD COLUMN ${column} TEXT`);
    if (!hasColumn("orders", "customer_id"))
      db.exec(
        "ALTER TABLE orders ADD COLUMN customer_id INTEGER REFERENCES customers(id)",
      );
    db.exec(
      "CREATE INDEX IF NOT EXISTS account_orders ON orders(customer_id,id)",
    );
    db.exec(
      require("node:fs").readFileSync(
        require("node:path").join(__dirname, "migrations/002.sql"),
        "utf8",
      ),
    );
    const promoColumns = [
      ["max_discount", "INTEGER NOT NULL DEFAULT 0"],
      ["starts_at", "TEXT"],
      ["expires_at", "TEXT"],
      ["per_customer_limit", "INTEGER NOT NULL DEFAULT 0"],
      ["scope_product_ids", "TEXT NOT NULL DEFAULT '[]'"],
      ["scope_category_ids", "TEXT NOT NULL DEFAULT '[]'"],
      ["public_announcement", "INTEGER NOT NULL DEFAULT 0"],
      ["title", "TEXT NOT NULL DEFAULT ''"],
      ["description", "TEXT NOT NULL DEFAULT ''"],
      ["paused", "INTEGER NOT NULL DEFAULT 0"],
      ["archived", "INTEGER NOT NULL DEFAULT 0"],
    ];
    for (const [column, type] of promoColumns)
      if (!hasColumn("promo_codes", column))
        db.exec(`ALTER TABLE promo_codes ADD COLUMN ${column} ${type}`);
    db.exec(`CREATE TABLE IF NOT EXISTS promo_redemptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      promo_id INTEGER NOT NULL REFERENCES promo_codes(id),
      order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      owner TEXT NOT NULL,
      customer_key TEXT NOT NULL,
      amount INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE(promo_id, customer_key, order_id)
    ); CREATE INDEX IF NOT EXISTS promo_redemptions_promo ON promo_redemptions(promo_id);`);
    if (!hasColumn("orders", "bonus_used"))
      db.exec(
        require("node:fs")
          .readFileSync(
            require("node:path").join(__dirname, "migrations/004.sql"),
            "utf8",
          )
          .replace("GREATEST(", "MAX("),
      );
    if (!hasColumn("orders", "visibility"))
      db.exec(
        require("node:fs").readFileSync(
          require("node:path").join(__dirname, "migrations/005.sql"),
          "utf8",
        ),
      );
    for (const [k, v] of require("./location-upgrade")(
      db.prepare("SELECT key,value FROM settings").all(),
    ))
      db.prepare(
        "INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      ).run(k, v);
  });
};
