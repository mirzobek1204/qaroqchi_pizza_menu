"use strict";
const { db, tx, nowIso } = require("../db");
const { check, str, int } = require("../services/settings");
const { record } = require("../services/activity");
const { notify } = require("../services/events");
const { randomInt } = require("node:crypto");
const sources = {
  orders:
    "SELECT id,order_number AS label,status,order_day FROM orders WHERE visibility='visible'",
  customers: "SELECT id,COALESCE(contact_phone,phone) AS label FROM customers",
  reviews: "SELECT order_id AS id,comment AS label,rating FROM order_reviews",
  products: "SELECT id,name AS label,is_active FROM products WHERE sample=0",
  categories: "SELECT id,name AS label FROM categories",
  promos: "SELECT id,code AS label,archived FROM promo_codes",
  android: "SELECT id,title AS label,active,kind FROM app_content",
};
const get = (sql, ...args) => db.prepare(sql).get(...args);
const run = (sql, ...args) => db.prepare(sql).run(...args);
const list = (sql, ...args) => db.prepare(sql).all(...args);
function validate(kind, b) {
  if (kind === "release") {
    const code = int(b.code, 1, 2100000000),
      size = int(b.size, 1, 300000000);
    check(
      typeof b.title === "string" &&
        typeof b.sha256 === "string" &&
        /^\d+\.\d+\.\d+$/.test(b.title) &&
        /^[0-9a-f]{64}$/.test(b.sha256),
    );
    const allowed = ["Qaroqchi-Pizza-Releases", "qaroqchi_pizza_menu"].map(
      (repo) =>
        "https://github.com/mirzobek1204/" +
        repo +
        "/releases/download/v" +
        b.title +
        "/Qaroqchi-Pizza-v" +
        b.title +
        ".apk",
    );
    check(allowed.includes(b.url), "APK manzili versiyaga mos emas");
    return {
      code,
      size,
      sha256: b.sha256,
      url: b.url,
      mandatory: b.mandatory === true,
      text: str(b.text, 1500),
    };
  }
  check(kind === "news");
  const from = b.from ? new Date(b.from + "+05:00").getTime() : 0,
    until = b.until ? new Date(b.until + "+05:00").getTime() : 8640000000000000;
  check(from >= 0 && until > from);
  return { from, until, text: str(b.text, 1500) };
}
const available =
  " NOT EXISTS (SELECT 1 FROM archive_entries ar WHERE ar.kind='android' AND ar.subject=app_content.id)";
async function content(active = false) {
  const rows = await list(
    "SELECT * FROM app_content WHERE " +
      available +
      (active ? " AND active=1" : "") +
      " ORDER BY created_at DESC",
  );
  return rows.map(({ payload, ...rest }) => ({
    ...rest,
    ...JSON.parse(payload),
  }));
}
async function modifyApp(b) {
  if (b.action === "create") {
    const title = str(b.title, 90),
      data = validate(b.kind, b);
    if (b.kind === "release")
      check(
        !(await content()).some((r) => r.code === data.code),
        "Bu build mavjud",
      );
    b.id = randomInt(1, 2147483647);
    await run(
      "INSERT INTO app_content(id,kind,title,payload,created_at) VALUES(?,?,?,?,?)",
      b.id,
      b.kind,
      title,
      JSON.stringify(data),
      nowIso(),
    );
    return;
  }
  const item = (await content()).find((r) => r.id === b.id);
  check(item);
  if (b.action === "edit" && item.kind === "news") {
    await run(
      "UPDATE app_content SET title=?,payload=? WHERE id=?",
      str(b.title, 90),
      JSON.stringify(validate("news", b)),
      b.id,
    );
    return;
  }
  check(["activate", "deactivate"].includes(b.action));
  if (b.action === "activate" && item.kind === "release") {
    validate("release", item);
    await run("UPDATE app_content SET active=0 WHERE kind='release'");
  }
  await run(
    "UPDATE app_content SET active=? WHERE id=?",
    Number(b.action === "activate"),
    item.id,
  );
}
async function banners() {
  return JSON.parse(
    (await get("SELECT value FROM settings WHERE key='platform_banners'"))
      ?.value || "[]",
  );
}
async function rows(kind, archived) {
  check(Object.hasOwn(sources, kind) || kind === "banners");
  if (archived)
    return list(
      "SELECT subject AS id,label FROM archive_entries WHERE kind=? ORDER BY archived_at DESC",
      kind,
    );
  if (kind === "banners")
    return (await banners()).map((v, i) => ({ id: i + 1, label: v.title }));
  return list(
    "SELECT src.* FROM (" +
      sources[kind] +
      ") src WHERE NOT EXISTS (SELECT 1 FROM archive_entries ar WHERE ar.kind=? AND ar.subject=src.id) ORDER BY src.id DESC",
    kind,
  );
}
async function operational(b, admin) {
  const { ids, action } = b;
  if (action === "remove") {
    check(
      String(admin) === process.env.QP_SUPER_ADMIN_ID && b.confirm === true,
      "Bosh administrator tasdig‘i zarur",
      403,
    );
    const auth = require("../services/auth");
    const account = await get(
      "SELECT password_hash FROM admins WHERE id=?",
      admin,
    );
    const [salt, hash] = account.password_hash.split(":");
    const key = await auth.derive(str(b.password, 256), salt);
    check(
      require("node:crypto").timingSafeEqual(key, Buffer.from(hash, "hex")),
      "Parol noto‘g‘ri",
      403,
    );
  }
  for (const id of ids) {
    const o = await get("SELECT * FROM orders WHERE id=?", id);
    check(
      o && ["done", "cancelled"].includes(o.status),
      "Faqat yakunlangan yoki bekor qilingan buyurtmalarni tanlang",
      409,
    );
    check(
      o.visibility === (action === "hide" ? "visible" : "deleted") &&
        !(await get(
          "SELECT 1 FROM archive_entries WHERE kind='orders' AND subject=?",
          id,
        )),
      "Ro‘yxat o‘zgargan",
      409,
    );
    if (action === "remove") {
      const items = await list(
        "SELECT * FROM order_items WHERE order_id=? ORDER BY id",
        id,
      );
      check(
        items.length &&
          items.reduce((n, i) => n + i.line_total, 0) === o.subtotal,
        "Chekni tekshiring",
        409,
      );
      const { owner, digest, request_key, public_token, ...snapshot } = o;
      await run(
        "INSERT INTO archive_entries(kind,subject,label,payload,archived_at) VALUES('financial_snapshot',?,?,?,?)",
        id,
        o.order_number,
        JSON.stringify({ ...snapshot, items }),
        nowIso(),
      );
    }
    await run(
      "UPDATE orders SET visibility=? WHERE id=?",
      { hide: "deleted", unhide: "visible", remove: "removed" }[action],
      id,
    );
    await record("orders." + action, id, admin);
  }
}
async function archive(b, admin) {
  const { kind, action, ids } = b;
  check(
    Array.isArray(ids) &&
      ids.length > 0 &&
      ids.length <= 100 &&
      ids.every(Number.isSafeInteger) &&
      new Set(ids).size === ids.length,
  );
  if (kind === "orders" && ["hide", "unhide", "remove"].includes(action))
    return operational(b, admin);
  check(["archive", "restore", "purge"].includes(action));
  const entries = await rows(kind, action !== "archive");
  const slides = kind === "banners" ? await banners() : null;
  for (const id of ids.sort((a, b) => b - a)) {
    const row = entries.find((x) => x.id === id);
    check(row, "Ro‘yxat yangilangan, qayta tekshiring", 409);
    if (action === "archive") {
      if (kind === "orders")
        check(
          ["cancelled", "done"].includes(row.status),
          "Faol buyurtmani o‘chirib bo‘lmaydi",
        );
      if (kind === "android")
        check(!row.active, "Avval reliz yoki e’lonni o‘chiring");
      if (kind === "categories")
        check(
          !(await get("SELECT id FROM products WHERE category_id=?", id)),
          "Avval mahsulotlarni boshqa toifaga o‘tkazing",
        );
      if (kind === "products")
        await run("UPDATE products SET is_active=0 WHERE id=?", id);
      if (kind === "promos")
        await run("UPDATE promo_codes SET archived=1 WHERE id=?", id);
      if (kind === "customers")
        await run("DELETE FROM customer_sessions WHERE customer_id=?", id);
      if (slides) {
        check(b.labels?.[id] === row.label, "Banner o‘zgargan");
        row.slide = slides.splice(id - 1, 1)[0];
      }
      await run(
        "INSERT INTO archive_entries(kind,subject,label,payload,archived_at) VALUES(?,?,?,?,?)",
        kind,
        slides ? randomInt(1, 2147483647) : id,
        row.label || "#" + id,
        JSON.stringify(row),
        nowIso(),
      );
    } else {
      const saved = JSON.parse(
        (
          await get(
            "SELECT payload FROM archive_entries WHERE kind=? AND subject=?",
            kind,
            id,
          )
        ).payload,
      );
      if (action === "restore") {
        if (kind === "products")
          await run(
            "UPDATE products SET is_active=? WHERE id=?",
            saved.is_active,
            id,
          );
        if (kind === "promos")
          await run(
            "UPDATE promo_codes SET archived=? WHERE id=?",
            saved.archived,
            id,
          );
        if (slides) {
          check(slides.length < 8, "Bannerlar limiti");
          slides.push(saved.slide);
        }
      } else {
        check(
          ["android", "categories", "banners"].includes(kind),
          "Tarixiy yozuvlar saqlanadi",
        );
        if (kind === "android")
          check(
            (await run("DELETE FROM app_content WHERE id=? AND active=0", id))
              .changes === 1,
          );
        if (kind === "categories")
          check(
            (
              await run(
                "DELETE FROM categories WHERE id=? AND NOT EXISTS (SELECT 1 FROM products WHERE category_id=?)",
                id,
                id,
              )
            ).changes === 1,
          );
      }
      await run(
        "DELETE FROM archive_entries WHERE kind=? AND subject=?",
        kind,
        id,
      );
    }
    await record(kind + "." + action, id, admin);
  }
  if (slides)
    await run(
      "UPDATE settings SET value=? WHERE key='platform_banners'",
      JSON.stringify(slides),
    );
}
module.exports = (app, wrap, limit) => {
  app.get(
    "/api/app/update",
    wrap(async (req, res) => {
      const items = await content(true),
        now = Date.now();
      res.json({
        release: items.find((r) => r.kind === "release") || null,
        news: items.filter(
          (r) => r.kind === "news" && r.from <= now && now < r.until,
        ),
      });
    }),
  );
  app.post(
    "/api/app/version",
    limit(12),
    wrap(async (req, res) => {
      const code = int(req.body.code, 1, 2100000000);
      await run(
        "INSERT INTO app_checks(build,checks,seen_at) VALUES(?,1,?) ON CONFLICT(build) DO UPDATE SET checks=app_checks.checks+1,seen_at=excluded.seen_at",
        code,
        nowIso(),
      );
      res.json({ ok: true });
    }),
  );
  app.get(
    "/api/admin/android",
    wrap(async (req, res) =>
      res.json({
        items: await content(),
        audit: await list(
          "SELECT action,subject,at FROM activity WHERE action LIKE 'app.%' ORDER BY at DESC LIMIT 100",
        ),
        stats: await list("SELECT * FROM app_checks ORDER BY build DESC"),
      }),
    ),
  );
  app.post(
    "/api/admin/android",
    wrap(async (req, res) => {
      await tx(async () => {
        await modifyApp(req.body);
        await record(
          "app." + req.body.action,
          req.body.id || null,
          req.adminId,
        );
      });
      notify("customers");
      res.json({ ok: true });
    }),
  );
  app.get(
    "/api/admin/archive",
    wrap(async (req, res) =>
      res.json(
        req.query.kind === "orders" && req.query.archived === "2"
          ? await list(
              "SELECT id,order_number AS label,order_day,status FROM orders WHERE visibility='deleted' ORDER BY id DESC",
            )
          : await rows(req.query.kind, req.query.archived === "1"),
      ),
    ),
  );
  app.post(
    "/api/admin/archive",
    limit(15),
    wrap(async (req, res) => {
      await tx(() => archive(req.body, req.adminId));
      notify("menu");
      res.json({ ok: true });
    }),
  );
};
