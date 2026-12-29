const pg = Boolean(process.env.DATABASE_URL);
if (!pg && process.env.DB_ENGINE === "postgres")
  throw Error("DATABASE_URL required");
const store = pg ? require("./postgres").open() : require("./sqlite");
const { db } = store;
const nowIso = () => new Date().toISOString();
// SQLite migrations are synchronous. Runtime transactions can await queries.
let pending = Promise.resolve();
function tx(fn) {
  if (pg) return store.tx(fn);
  const next = pending.then(async () => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = await fn();
      db.exec("COMMIT");
      return result;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  });
  pending = next.catch(() => {});
  return next;
}
// Static, parameter-free reads that belong together take a single Neon round trip.
async function readBatch(statements) {
  if (pg) return db.batch(statements);
  return statements.map((s) => db.prepare(s).all());
}
async function menuRows() {
  return readBatch([
    `
    SELECT s.id, s.product_id, s.label, s.price
    FROM product_sizes s
    JOIN products p ON p.id = s.product_id
    WHERE p.is_active = 1 AND p.sample=0
    ORDER BY s.product_id, s.sort_order, s.id
  `,
    `
    SELECT p.id, p.category_id, c.name AS category_name, p.name, p.description, p.image_path,
           p.bundle,p.ingredients,p.stop_until,p.sample,p.is_available, p.is_featured, p.discount_percent, p.sort_order
    FROM products p
    JOIN categories c ON c.id = p.category_id
    WHERE p.is_active = 1 AND p.sample=0
    ORDER BY c.sort_order, c.id, p.sort_order, p.id
  `,
    `
    SELECT c.id, c.name, c.emoji, c.sort_order
    FROM categories c
    WHERE EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.id AND p.is_active = 1)
    ORDER BY c.sort_order, c.id
  `,
    "SELECT key,value FROM settings",
    "SELECT id,code,type,value,scope_product_ids,scope_category_ids,per_customer_limit,revision,announce,banner,max_discount,min_subtotal,valid_from,valid_until,starts_at,expires_at,title,description,used_count,max_uses,public_announcement,paused,archived,is_active FROM promo_codes WHERE public_announcement=1 ORDER BY COALESCE(starts_at, created_at), id DESC",
    "SELECT product_id id FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.status='done' GROUP BY product_id ORDER BY sum(qty) DESC LIMIT 6",
  ]);
}
async function findPromoByCode(code) {
  return await db
    .prepare("SELECT * FROM promo_codes WHERE code = ?")
    .get(String(code).toUpperCase());
}

async function getSettings() {
  const out = {};
  for (const r of await db.prepare("SELECT key, value FROM settings").all())
    out[r.key] = r.value;
  return out;
}

module.exports = {
  db,
  pg,
  DB_PATH: store.DB_PATH,
  tx,
  nowIso,
  getSettings,
  findPromoByCode,
  readBatch,
  menuRows,
};
