"use strict";

const fs = require("fs");
const path = require("path");
const Database = require("node:sqlite").DatabaseSync;

const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(__dirname, "..", "data", "qaroqchi.db");

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.exec(
  "PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON",
);

/* ------------------------------------------------------------------ */
/* SXEMA                                                               */
/* ------------------------------------------------------------------ */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL UNIQUE,
  emoji       TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id      INTEGER NOT NULL REFERENCES categories(id),
  name             TEXT    NOT NULL,
  description      TEXT    NOT NULL DEFAULT '',
  image_path       TEXT,                          -- fayl nomi (uploads/) yoki to'liq https:// havola
  is_active        INTEGER NOT NULL DEFAULT 1,    -- 1: menyuda ko'rinadi (0: yashirilgan / soft delete)
  is_available     INTEGER NOT NULL DEFAULT 1,    -- 0: stop-list ("Tugagan")
  is_featured      INTEGER NOT NULL DEFAULT 0,    -- "Mashhur taomlar" bo'limida chiqadi
  discount_percent INTEGER NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 90),
  sort_order       INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT    NOT NULL,
  updated_at       TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id, sort_order);

CREATE TABLE IF NOT EXISTS product_sizes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  label       TEXT    NOT NULL,
  price       INTEGER NOT NULL CHECK (price >= 0),   -- so'mda, butun son
  sort_order  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_sizes_product ON product_sizes(product_id, sort_order);

CREATE TABLE IF NOT EXISTS promo_codes (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  code          TEXT    NOT NULL UNIQUE,          -- har doim KATTA harfda saqlanadi
  type          TEXT    NOT NULL CHECK (type IN ('percent', 'free_delivery')),
  value         INTEGER NOT NULL DEFAULT 0,       -- percent bo'lsa foiz, aks holda 0
  min_subtotal  INTEGER NOT NULL DEFAULT 0,
  max_uses      INTEGER,                          -- NULL: cheklanmagan
  used_count    INTEGER NOT NULL DEFAULT 0,
  valid_from    TEXT,
  valid_until   TEXT,
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  public_token    TEXT    NOT NULL UNIQUE,        -- mijoz sahifasi (/order/:token) uchun taxmin qilib bo'lmaydigan kalit
  order_day       TEXT    NOT NULL,               -- 'YYYY-MM-DD' (restoran vaqti bilan)
  order_seq       INTEGER NOT NULL,               -- shu kundagi ketma-ket raqam
  order_number    TEXT    NOT NULL,               -- '0042' (ekranda '#0042' ko'rinishida chiqadi)
  customer_name   TEXT    NOT NULL,
  phone           TEXT    NOT NULL,
  address         TEXT    NOT NULL,
  lat             REAL,
  lng             REAL,
  comment         TEXT,
  payment_method  TEXT    NOT NULL CHECK (payment_method IN ('naqd', 'karta')),
  status          TEXT    NOT NULL DEFAULT 'new'
                  CHECK (status IN ('new', 'accepted', 'preparing', 'delivering', 'done', 'cancelled')),
  cancel_reason   TEXT,
  subtotal        INTEGER NOT NULL,
  discount        INTEGER NOT NULL DEFAULT 0,
  delivery_fee    INTEGER NOT NULL DEFAULT 0,
  total           INTEGER NOT NULL,
  promo_code      TEXT,
  distance_km     REAL,
  client_ip       TEXT,
  created_at      TEXT    NOT NULL,
  updated_at      TEXT    NOT NULL,
  UNIQUE (order_day, order_seq)
);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
CREATE INDEX IF NOT EXISTS idx_orders_status  ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_phone   ON orders(phone);

CREATE TABLE IF NOT EXISTS order_items (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id      INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id    INTEGER REFERENCES products(id) ON DELETE SET NULL,  -- faqat ma'lumot uchun
  -- Buyurtma vaqtidagi NUSXA: menyu keyin o'zgarsa ham eski cheklar buzilmaydi
  product_name  TEXT    NOT NULL,
  size_label    TEXT    NOT NULL,
  unit_price    INTEGER NOT NULL,
  qty           INTEGER NOT NULL CHECK (qty > 0),
  line_total    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id);

CREATE TABLE IF NOT EXISTS settings (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL                              -- murakkab qiymatlar JSON matn sifatida
);

CREATE TABLE IF NOT EXISTS admins (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  username       TEXT NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,
  created_at     TEXT NOT NULL
);
`;

function init() {
  db.exec(SCHEMA);
}

const nowIso = () => new Date().toISOString();

/** Bir nechta amalni bitta tranzaksiyada bajarish. */
function tx(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

/* ------------------------------------------------------------------ */
/* SOZLAMALAR                                                          */
/* ------------------------------------------------------------------ */
function getSettings() {
  const out = {};
  for (const r of db.prepare("SELECT key, value FROM settings").all())
    out[r.key] = r.value;
  return out;
}

function seedSetting(key, value) {
  // Mavjud bo'lsa TEGMAYDI (admin o'zgartirgan qiymat seed bilan qayta yozilmaydi)
  db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING",
  ).run(key, String(value));
}

/* ------------------------------------------------------------------ */
/* MENYU (mijoz uchun)                                                 */
/* ------------------------------------------------------------------ */
/** Ichida kamida bitta faol mahsuloti bor kategoriyalar. */
function listMenuCategories() {
  return db
    .prepare(
      `
    SELECT c.id, c.name, c.emoji, c.sort_order
    FROM categories c
    WHERE EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.id AND p.is_active = 1)
    ORDER BY c.sort_order, c.id
  `,
    )
    .all();
}

function listActiveProducts() {
  return db
    .prepare(
      `
    SELECT p.id, p.category_id, c.name AS category_name, p.name, p.description, p.image_path,
           p.ingredients,p.stop_until,p.sample,p.is_available, p.is_featured, p.discount_percent, p.sort_order
    FROM products p
    JOIN categories c ON c.id = p.category_id
    WHERE p.is_active = 1 AND p.sample=0
    ORDER BY c.sort_order, c.id, p.sort_order, p.id
  `,
    )
    .all();
}

function listActiveProductSizes() {
  return db
    .prepare(
      `
    SELECT s.id, s.product_id, s.label, s.price
    FROM product_sizes s
    JOIN products p ON p.id = s.product_id
    WHERE p.is_active = 1 AND p.sample=0
    ORDER BY s.product_id, s.sort_order, s.id
  `,
    )
    .all();
}

/* ------------------------------------------------------------------ */
/* PROMOKODLAR                                                         */
/* ------------------------------------------------------------------ */
function findPromoByCode(code) {
  return db
    .prepare("SELECT * FROM promo_codes WHERE code = ?")
    .get(String(code).toUpperCase());
}

/* ------------------------------------------------------------------ */
/* SEED YORDAMCHILARI                                                  */
/* ------------------------------------------------------------------ */
function seedCategory(name, emoji, sortOrder) {
  db.prepare(
    "INSERT INTO categories (name, emoji, sort_order) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
  ).run(name, emoji, sortOrder);
  return db.prepare("SELECT id FROM categories WHERE name = ?").get(name).id;
}

/** Mahsulot shu kategoriyada shu nom bilan bo'lmasa qo'shadi. Qo'shilgan bo'lsa true qaytaradi. */
function seedProduct(p) {
  const exists = db
    .prepare("SELECT 1 FROM products WHERE category_id = ? AND name = ?")
    .get(p.categoryId, p.name);
  if (exists) return false;
  const now = nowIso();
  const info = db
    .prepare(
      `
    INSERT INTO products (category_id, name, description, image_path, is_active, is_available,
                          is_featured, discount_percent, sort_order, created_at, updated_at)
    VALUES (?, ?, ?, ?, 1, 1, ?, ?, ?, ?, ?)
  `,
    )
    .run(
      p.categoryId,
      p.name,
      p.description,
      p.imagePath || null,
      p.isFeatured ? 1 : 0,
      p.discountPercent || 0,
      p.sortOrder || 0,
      now,
      now,
    );
  const ins = db.prepare(
    "INSERT INTO product_sizes (product_id, label, price, sort_order) VALUES (?, ?, ?, ?)",
  );
  p.sizes.forEach(([label, price], i) =>
    ins.run(info.lastInsertRowid, label, price, i),
  );
  return true;
}

function seedPromo(p) {
  db.prepare(
    `
    INSERT INTO promo_codes (code, type, value, min_subtotal, max_uses, valid_from, valid_until, is_active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
    ON CONFLICT(code) DO NOTHING
  `,
  ).run(
    p.code.toUpperCase(),
    p.type,
    p.value || 0,
    p.minSubtotal || 0,
    p.maxUses ?? null,
    p.validFrom ?? null,
    p.validUntil ?? null,
    nowIso(),
  );
}

function countProducts() {
  return db.prepare("SELECT COUNT(*) AS n FROM products").get().n;
}

module.exports = {
  db,
  DB_PATH,
  init,
  tx,
  nowIso,
  // sozlamalar
  getSettings,
  seedSetting,
  // menyu
  listMenuCategories,
  listActiveProducts,
  listActiveProductSizes,
  // promokod
  findPromoByCode,
  // seed
  seedCategory,
  seedProduct,
  seedPromo,

  countProducts,
};
