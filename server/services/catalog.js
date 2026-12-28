const { db, tx, nowIso, pg, readBatch } = require("../db");
const { str, check, int, until, current } = require("./settings");
const { imageUrl, promoStatus } = require("./menu");
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");
const { randomUUID } = require("node:crypto");
const uploads = process.env.UPLOAD_DIR || path.join(__dirname, "../uploads");
async function catalog() {
  const [categories, sizes, active, promos, [analytics], mostUsed, config] =
    await readBatch([
      "SELECT id,name FROM categories c WHERE NOT EXISTS (SELECT 1 FROM archive_entries ar WHERE ar.kind='categories' AND ar.subject=c.id) ORDER BY sort_order,id",
      "SELECT id,label,price,product_id FROM product_sizes ORDER BY sort_order,id",
      "SELECT * FROM products p WHERE sample=0 AND NOT EXISTS (SELECT 1 FROM archive_entries ar WHERE ar.kind='products' AND ar.subject=p.id) ORDER BY category_id,sort_order,id",
      "SELECT * FROM promo_codes p WHERE NOT EXISTS (SELECT 1 FROM archive_entries ar WHERE ar.kind='promos' AND ar.subject=p.id) ORDER BY id DESC",
      `SELECT count(*) total,
    COALESCE((SELECT count(*) FROM promo_redemptions),0) redemptions,
    COALESCE((SELECT sum(amount) FROM promo_redemptions),0) discounts,
    COALESCE((SELECT sum(CASE WHEN o.status='done' AND o.promo_code IS NOT NULL THEN o.total ELSE 0 END) FROM orders o),0) revenue
    FROM promo_codes`,
      "SELECT p.code, p.used_count, p.max_uses FROM promo_codes p ORDER BY p.used_count DESC, p.id DESC LIMIT 5",
      "SELECT key,value FROM settings",
    ]);
  const products = active.map((p) => ({
    ...p,
    image: imageUrl(p.image_path),
    sizes: sizes
      .filter((z) => z.product_id === p.id)
      .map(({ id, label, price }) => ({ id, label, price })),
    is_available:
      !!p.is_available || (!!p.stop_until && p.stop_until <= Date.now()),
  }));

  for (const p of promos) {
    p.starts_at ||= p.valid_from;
    p.expires_at ||= p.valid_until;
  }

  analytics.active = promos.filter((p) => promoStatus(p) === "active").length;

  return {
    categories,
    products,
    promos,
    analytics: { ...analytics, mostUsed },
    restaurant: await current(Date.now(), config),
  };
}
const campaignDate = (value) => {
  if (!value) return null;
  const raw = String(value);
  const date = new Date(
    /[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? raw : raw + "+05:00",
  );
  check(!Number.isNaN(date.getTime()), "Sana va vaqtni tekshiring");
  return date.toISOString();
};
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
  const output = image
    .rotate()
    .resize({
      width: 1500,
      height: 1500,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 86 });
  if (pg) {
    await db
      .prepare("INSERT INTO media(name,content) VALUES(?,?)")
      .run(file, await output.toBuffer());
  } else {
    fs.mkdirSync(uploads, { recursive: true });
    await output.toFile(path.join(uploads, file));
  }
  res.json({ image: "/uploads/" + file });
}
async function validateImage(image) {
  check(
    typeof image === "string" &&
      /^\/uploads\/[a-f0-9-]{36}\.webp$/.test(image) &&
      (pg
        ? await db
            .prepare("SELECT 1 FROM media WHERE name=?")
            .get(image.slice(9))
        : fs.existsSync(path.join(uploads, path.basename(image)))),
    "Rasmni yuklang",
  );
  return image.slice(9);
}
async function modify(b, adminId) {
  await tx(async () => {
    const { action, id } = b;
    if (id != null) int(id);
    if (adminId)
      await require("./activity").record(
        "catalog." + str(action, 40),
        id || null,
        adminId,
      );
    const product = async () => {
      const p = await db
        .prepare(
          "SELECT * FROM products p WHERE id=? AND sample=0 AND NOT EXISTS (SELECT 1 FROM archive_entries ar WHERE ar.kind='products' AND ar.subject=p.id)",
        )
        .get(int(id, 1));
      check(p, "Taom topilmadi", 404);
      return p;
    };
    const category = async (n) =>
      check(
        await db
          .prepare(
            "SELECT id FROM categories c WHERE id=? AND NOT EXISTS (SELECT 1 FROM archive_entries ar WHERE ar.kind='categories' AND ar.subject=c.id)",
          )
          .get(int(n, 1)),
        "Toifani tanlang",
      );
    if (action === "promo") {
      const code = str(b.code, 24).toUpperCase();
      check(
        /^[A-Z0-9_-]{1,24}$/.test(code),
        "Kodda lotin harflari, raqam, chiziqcha yoki pastki chiziq ishlating",
      );
      check(["free_delivery", "percent", "fixed"].includes(b.type));
      const value =
        b.type === "percent"
          ? int(b.value, 1, 100)
          : b.type === "fixed"
            ? int(b.value, 1, 10000000)
            : 0;
      const min = int(b.minimum);
      const maxDiscount = int(b.max_discount || 0, 0, 10000000);
      const startsAt = campaignDate(b.starts_at);
      const expiresAt = campaignDate(b.expires_at);
      check(
        !startsAt || !expiresAt || startsAt < expiresAt,
        "Kampaniya sanalarini tekshiring",
      );
      const scopeProducts = Array.isArray(b.scope_product_ids)
        ? b.scope_product_ids.map(Number)
        : [];
      const scopeCategories = Array.isArray(b.scope_category_ids)
        ? b.scope_category_ids.map(Number)
        : [];
      for (const pid of scopeProducts)
        check(
          await db
            .prepare("SELECT 1 FROM products WHERE id=? AND sample=0")
            .get(int(pid, 1)),
          "Taomni tekshiring",
        );
      for (const cid of scopeCategories) await category(cid);
      const fields = [
        b.type,
        value,
        min,
        maxDiscount,
        startsAt,
        expiresAt,
        int(b.max_uses || 0),
        int(b.per_customer_limit || 0),
        JSON.stringify(scopeProducts),
        JSON.stringify(scopeCategories),
        Number(b.public_announcement === true),
        str(b.title || code, 100, false),
        str(b.description || "", 500, false),
        Number(b.paused === true),
        Number(b.archived === true),
      ];
      if (id) {
        check(
          (
            await db
              .prepare(
                "UPDATE promo_codes SET valid_from=NULL,valid_until=NULL,type=?,value=?,min_subtotal=?,max_discount=?,starts_at=?,expires_at=?,max_uses=?,per_customer_limit=?,scope_product_ids=?,scope_category_ids=?,public_announcement=?,title=?,description=?,paused=?,archived=?,is_active=? WHERE id=? AND code=? AND archived=0",
              )
              .run(...fields, Number(b.active !== false), int(id, 1), code)
          ).changes,
          "Kod topilmadi",
        );
      } else {
        check(
          !(await db
            .prepare("SELECT 1 FROM promo_codes WHERE code=?")
            .get(code)),
          "Bu kod mavjud",
        );
        await db
          .prepare(
            "INSERT INTO promo_codes(code,type,value,min_subtotal,max_discount,starts_at,expires_at,max_uses,per_customer_limit,scope_product_ids,scope_category_ids,public_announcement,title,description,paused,archived,is_active,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
          )
          .run(code, ...fields, Number(b.active !== false), nowIso());
      }
    } else if (action === "promo-duplicate") {
      const source = await db
        .prepare("SELECT * FROM promo_codes WHERE id=?")
        .get(int(id, 1));
      check(source, "Promokod topilmadi", 404);
      const code = str(b.code, 24).toUpperCase();
      check(
        /^[A-Z0-9_-]{1,24}$/.test(code) &&
          !(await db
            .prepare("SELECT 1 FROM promo_codes WHERE code=?")
            .get(code)),
        "Yangi kodni tekshiring",
      );
      await db
        .prepare(
          "INSERT INTO promo_codes(code,type,value,min_subtotal,max_discount,starts_at,expires_at,max_uses,per_customer_limit,scope_product_ids,scope_category_ids,public_announcement,title,description,paused,archived,is_active,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        )
        .run(
          code,
          source.type,
          source.value,
          source.min_subtotal,
          source.max_discount,
          source.starts_at || source.valid_from,
          source.expires_at || source.valid_until,
          source.max_uses,
          source.per_customer_limit,
          source.scope_product_ids,
          source.scope_category_ids,
          source.public_announcement,
          source.title,
          source.description,
          1,
          0,
          1,
          nowIso(),
        );
    } else if (["promo-pause", "promo-archive"].includes(action)) {
      check(
        await db
          .prepare("SELECT 1 FROM promo_codes WHERE id=?")
          .get(int(id, 1)),
        "Promokod topilmadi",
        404,
      );
      await db
        .prepare(
          `UPDATE promo_codes SET ${action === "promo-pause" ? "paused=CASE WHEN is_active=0 THEN 0 ELSE 1-paused END,is_active=1" : "archived=1,public_announcement=0"} WHERE id=?`,
        )
        .run(int(id, 1));
    } else if (action === "stop") {
      await product();
      await db
        .prepare(
          "UPDATE products SET is_available=?,stop_until=?,updated_at=? WHERE id=?",
        )
        .run(
          b.period ? 0 : 1,
          b.period ? await until(b.period) : null,
          nowIso(),
          id,
        );
    } else if (action === "archive") {
      await product();
      await db
        .prepare(
          "UPDATE products SET is_active=1-is_active,updated_at=? WHERE id=?",
        )
        .run(nowIso(), id);
    } else if (action === "category") {
      if (id) await category(id);
      if (b.remove) {
        check(
          id &&
            !(await db
              .prepare("SELECT 1 FROM products WHERE category_id=?")
              .get(id)),
          "Avval taomlarni boshqa toifaga o‘tkazing",
        );
        await db.prepare("DELETE FROM categories WHERE id=?").run(id);
      } else {
        const name = str(b.name, 40);
        check(
          !(await db
            .prepare("SELECT id FROM categories WHERE name=? AND id<>?")
            .get(name, id || 0)),
          "Bu toifa mavjud",
        );
        if (id)
          await db
            .prepare("UPDATE categories SET name=? WHERE id=?")
            .run(name, id);
        else
          await db
            .prepare("INSERT INTO categories(name,sort_order) VALUES(?,100)")
            .run(name);
      }
    } else if (action === "banners") {
      check(Array.isArray(b.banners) && b.banners.length <= 8);
      const r = {};
      r.banners = [];
      for (const x of b.banners) {
        if (x.image) await validateImage(x.image);
        check(
          await db
            .prepare("SELECT id FROM products WHERE id=? AND sample=0")
            .get(int(x.product, 1)),
        );
        r.banners.push({
          title: str(x.title, 48),
          subtitle: str(x.subtitle, 90, false),
          product: x.product,
          image: x.image || "",
        });
      }
      await db
        .prepare(
          "INSERT INTO settings(key,value) VALUES('platform_banners',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        )
        .run(JSON.stringify(r.banners));
    } else if (action === "product") {
      const old = id ? await product() : null;
      await category(b.category_id);
      const pic =
        b.image && b.image !== imageUrl(old?.image_path)
          ? await validateImage(b.image)
          : old?.image_path;
      check(pic, "Taom rasmini yuklang");
      const fields = [
        b.category_id,
        str(b.name, 80),
        str(b.description, 500, false),
        str(b.ingredients, 500, false),
        pic,
        int(b.sort_order ?? old?.sort_order ?? 100, 0, 100000),
        Number(b.is_active !== false),
        Number(b.is_featured === true),
        nowIso(),
      ];
      let pid = id;
      if (id)
        await db
          .prepare(
            "UPDATE products SET category_id=?,name=?,description=?,ingredients=?,image_path=?,sort_order=?,is_active=?,is_featured=?,updated_at=? WHERE id=?",
          )
          .run(...fields, id);
      else
        pid = (
          await db
            .prepare(
              "INSERT INTO products(category_id,name,description,ingredients,image_path,sort_order,is_active,is_featured,updated_at,created_at) VALUES(?,?,?,?,?,?,?,?,?,?) RETURNING id",
            )
            .get(...fields, nowIso())
        ).id;
      check(Array.isArray(b.sizes) && b.sizes.length <= 16);
      const labels = new Set(),
        used = new Set();
      for (const [i, s] of b.sizes.entries()) {
        const label = str(s.label, 32),
          price = int(s.price, 1);
        check(
          !labels.has(label) && (!s.id || !used.has(s.id)),
          "O‘lchamlar takrorlangan",
        );
        labels.add(label);
        if (s.id) {
          check(
            (
              await db
                .prepare(
                  "UPDATE product_sizes SET label=?,price=?,sort_order=? WHERE product_id=? AND id=?",
                )
                .run(label, price, i, pid, int(s.id, 1))
            ).changes,
          );
          used.add(s.id);
        } else
          used.add(
            (
              await db
                .prepare(
                  "INSERT INTO product_sizes(label,price,sort_order,product_id) VALUES(?,?,?,?) RETURNING id",
                )
                .get(label, price, i, pid)
            ).id,
          );
      }
      for (const s of await db
        .prepare("SELECT id FROM product_sizes WHERE product_id=?")
        .all(pid))
        if (!used.has(s.id))
          await db.prepare("DELETE FROM product_sizes WHERE id=?").run(s.id);
    } else check(false);
  });
}
module.exports = { catalog, modify, uploads, upload };
