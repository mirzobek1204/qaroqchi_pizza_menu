const { db, tx, nowIso } = require("../db");
const { str, check, int, until, current } = require("./settings");
const { imageUrl } = require("./menu");
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");
const { randomUUID } = require("node:crypto");
const uploads = process.env.UPLOAD_DIR || path.join(__dirname, "../uploads");
function catalog() {
  const categories = db
    .prepare("SELECT id,name FROM categories ORDER BY sort_order,id")
    .all();
  const sizes = db.prepare(
    "SELECT id,label,price FROM product_sizes WHERE product_id=? ORDER BY sort_order,id",
  );
  const products = db
    .prepare(
      "SELECT * FROM products WHERE sample=0 ORDER BY category_id,sort_order,id",
    )
    .all()
    .map((p) => ({
      ...p,
      image: imageUrl(p.image_path),
      sizes: sizes.all(p.id),
      is_available:
        !!p.is_available || (!!p.stop_until && p.stop_until <= Date.now()),
    }));
  const promos = db
    .prepare(
      "SELECT id,code,type,value,min_subtotal,used_count,is_active FROM promo_codes ORDER BY id DESC",
    )
    .all();
  return { categories, products, promos, restaurant: current() };
}
async function upload(req, res) {
  check(Buffer.isBuffer(req.body), "Rasm tanlang");
  const image = sharp(req.body, {
    limitInputPixels: 20000000,
    failOn: "warning",
  });
  const meta = await image.metadata().catch(() => null);
  check(
    ["jpeg", "png", "webp"].includes(meta?.format) && !meta.pages,
    "JPG, PNG yoki WebP rasm tanlang",
  );
  const file = randomUUID() + ".webp";
  fs.mkdirSync(uploads, { recursive: true });
  await image
    .rotate()
    .resize({
      width: 1500,
      height: 1500,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 86 })
    .toFile(path.join(uploads, file));
  res.json({ image: "/uploads/" + file });
}
function validateImage(image) {
  check(
    typeof image === "string" &&
      /^\/uploads\/[a-f0-9-]{36}\.webp$/.test(image) &&
      fs.existsSync(path.join(uploads, path.basename(image))),
    "Rasmni yuklang",
  );
  return image.slice(9);
}
function modify(b) {
  tx(() => {
    const { action, id } = b;
    const product = () => {
      const p = db
        .prepare("SELECT * FROM products WHERE id=? AND sample=0")
        .get(int(id, 1));
      check(p, "Taom topilmadi", 404);
      return p;
    };
    const category = (n) =>
      check(
        db.prepare("SELECT id FROM categories WHERE id=?").get(int(n, 1)),
        "Toifani tanlang",
      );
    if (action === "promo") {
      const code = str(b.code, 24).toUpperCase();
      check(
        /^[A-Z0-9_-]{1,24}$/.test(code),
        "Kodda lotin harflari, raqam, chiziqcha yoki pastki chiziq ishlating",
      );
      check(["free_delivery", "percent"].includes(b.type));
      const value = b.type === "percent" ? int(b.value, 1, 100) : 0;
      const min = int(b.minimum);
      if (id) {
        check(
          db
            .prepare(
              "UPDATE promo_codes SET type=?,value=?,min_subtotal=?,is_active=? WHERE id=? AND code=?",
            )
            .run(
              b.type,
              value,
              min,
              Number(b.active === true),
              int(id, 1),
              code,
            ).changes,
          "Kod topilmadi",
        );
      } else {
        check(
          !db.prepare("SELECT 1 FROM promo_codes WHERE code=?").get(code),
          "Bu kod mavjud",
        );
        db.prepare(
          "INSERT INTO promo_codes(code,type,value,min_subtotal,is_active,created_at) VALUES(?,?,?,?,?,?)",
        ).run(code, b.type, value, min, Number(b.active === true), nowIso());
      }
    } else if (action === "stop") {
      product();
      db.prepare(
        "UPDATE products SET is_available=?,stop_until=?,updated_at=? WHERE id=?",
      ).run(b.period ? 0 : 1, b.period ? until(b.period) : null, nowIso(), id);
    } else if (action === "archive") {
      product();
      db.prepare(
        "UPDATE products SET is_active=1-is_active,updated_at=? WHERE id=?",
      ).run(nowIso(), id);
    } else if (action === "category") {
      if (id) category(id);
      if (b.remove) {
        check(
          id &&
            !db.prepare("SELECT 1 FROM products WHERE category_id=?").get(id),
          "Avval taomlarni boshqa toifaga o‘tkazing",
        );
        db.prepare("DELETE FROM categories WHERE id=?").run(id);
      } else {
        const name = str(b.name, 40);
        check(
          !db
            .prepare("SELECT id FROM categories WHERE name=? AND id<>?")
            .get(name, id || 0),
          "Bu toifa mavjud",
        );
        if (id)
          db.prepare("UPDATE categories SET name=? WHERE id=?").run(name, id);
        else
          db.prepare(
            "INSERT INTO categories(name,sort_order) VALUES(?,100)",
          ).run(name);
      }
    } else if (action === "banners") {
      check(Array.isArray(b.banners) && b.banners.length <= 8);
      const r = {};
      r.banners = b.banners.map((x) => {
        if (x.image) validateImage(x.image);
        check(
          db
            .prepare("SELECT id FROM products WHERE id=? AND sample=0")
            .get(int(x.product, 1)),
        );
        return {
          title: str(x.title, 48),
          subtitle: str(x.subtitle, 90, false),
          product: x.product,
          image: x.image || "",
        };
      });
      db.prepare(
        "INSERT OR REPLACE INTO settings(key,value) VALUES('platform_banners',?)",
      ).run(JSON.stringify(r.banners));
    } else if (action === "product") {
      const old = id ? product() : null;
      category(b.category_id);
      const pic =
        b.image && b.image !== imageUrl(old?.image_path)
          ? validateImage(b.image)
          : old?.image_path;
      check(pic, "Taom rasmini yuklang");
      const fields = [
        b.category_id,
        str(b.name, 80),
        str(b.description, 500, false),
        str(b.ingredients, 500, false),
        pic,
        Number(b.is_featured === true),
        nowIso(),
      ];
      let pid = id;
      if (id)
        db.prepare(
          "UPDATE products SET category_id=?,name=?,description=?,ingredients=?,image_path=?,is_featured=?,updated_at=? WHERE id=?",
        ).run(...fields, id);
      else
        pid = db
          .prepare(
            "INSERT INTO products(category_id,name,description,ingredients,image_path,is_featured,updated_at,created_at) VALUES(?,?,?,?,?,?,?,?)",
          )
          .run(...fields, nowIso()).lastInsertRowid;
      check(Array.isArray(b.sizes) && b.sizes.length <= 16);
      const labels = new Set(),
        used = new Set();
      b.sizes.forEach((s, i) => {
        const label = str(s.label, 32),
          price = int(s.price, 1);
        check(
          !labels.has(label) && (!s.id || !used.has(s.id)),
          "O‘lchamlar takrorlangan",
        );
        labels.add(label);
        if (s.id) {
          check(
            db
              .prepare(
                "UPDATE product_sizes SET label=?,price=?,sort_order=? WHERE product_id=? AND id=?",
              )
              .run(label, price, i, pid, int(s.id, 1)).changes,
          );
          used.add(s.id);
        } else
          used.add(
            db
              .prepare(
                "INSERT INTO product_sizes(label,price,sort_order,product_id) VALUES(?,?,?,?)",
              )
              .run(label, price, i, pid).lastInsertRowid,
          );
      });
      for (const s of db
        .prepare("SELECT id FROM product_sizes WHERE product_id=?")
        .all(pid))
        if (!used.has(s.id))
          db.prepare("DELETE FROM product_sizes WHERE id=?").run(s.id);
    } else check(false);
  });
}
module.exports = { catalog, modify, uploads, upload };
