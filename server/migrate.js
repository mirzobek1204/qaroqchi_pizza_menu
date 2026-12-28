const store = require("./db");
const { db } = store;
module.exports = function migrate() {
  store.init();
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
};
