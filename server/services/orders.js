const { db, nowIso, tx } = require("../db");
const { token, hash } = require("./auth");
const { check, str, int, local } = require("./settings");
const { buildMenu, checkPromo } = require("./menu");
function orders(owner) {
  const query = owner ? " WHERE owner=?" : "";
  const rows = db
    .prepare(
      "SELECT id,order_number,customer_name,phone,address,entrance,lat,lng,comment,payment_method,status,ready,cancel_reason,subtotal,discount,delivery_fee,total,created_at,updated_at,mode FROM orders" +
        query +
        " ORDER BY id DESC",
    )
    .all(...(owner ? [owner] : []));
  const items = db.prepare(
    "SELECT product_name,size_label,unit_price,qty,line_total FROM order_items WHERE order_id=?",
  );
  for (const o of rows) {
    o.items = items.all(o.id);
    if (o.ready && o.status === "preparing") o.status = "ready";
  }
  return rows;
}
function create(owner, b) {
  return tx(() => {
    check(/^[a-zA-Z0-9-]{20,80}$/.test(str(b.key, 80)));
    const digest = hash(
      JSON.stringify(b, (_key, value) =>
        value && typeof value === "object" && !Array.isArray(value)
          ? Object.fromEntries(
              Object.entries(value).sort(([a], [b]) => a.localeCompare(b)),
            )
          : value,
      ),
    );
    const existing = db
      .prepare("SELECT id,digest FROM orders WHERE owner=? AND request_key=?")
      .get(owner, b.key);
    if (existing) {
      check(existing.digest === digest, "So‘rov o‘zgargan", 409);
      return { id: existing.id, repeat: true };
    }
    const { restaurant: r, products } = buildMenu();
    check(!r.reason, r.reason, 409);
    const { mode, lat = null, lng = null } = b;
    check(
      ["pickup", "delivery"].includes(mode) && r[mode] && b.payment === "naqd",
      "Buyurtma usulini tekshiring",
    );
    const delivery = mode === "delivery";
    check(
      (lat === null && lng === null) ||
        (delivery &&
          Number.isFinite(lat) &&
          Number.isFinite(lng) &&
          Math.abs(lat) <= 90 &&
          Math.abs(lng) <= 180),
    );
    const name = str(b.name, 70),
      phone = str(b.phone, 24).replace(/[\s()-]/g, "");
    check(
      name.length >= 2 && /^\+998[1-9]\d{8}$/.test(phone),
      "Ism va telefonni tekshiring",
    );
    const address = delivery ? str(b.address, 250) : "",
      entrance = delivery ? str(b.entrance || "", 100, false) : "";
    check(!delivery || address.length >= 4, "To‘liq manzilni kiriting");
    const comment = str(b.comment || "", 500, false);
    check(Array.isArray(b.items) && b.items.length > 0 && b.items.length <= 80);
    const seen = new Set();
    let subtotal = 0;
    const lines = b.items.map((x) => {
      const p = products.find((p) => p.id === x?.id),
        s = p?.sizes.find((s) => s.id === x.sizeId);
      check(
        p?.is_available && s && !seen.has(s.id),
        "Taom yoki o‘lcham mavjud emas",
        409,
      );
      seen.add(s.id);
      const price = Math.round((s.price * (100 - p.discount_percent)) / 100);
      check(
        price > 0 && x.price === price,
        "Narx o‘zgardi. Savatni tekshiring",
        409,
      );
      const qty = int(x.qty, 1, 50);
      subtotal += price * qty;
      return [p.id, p.name, s.label, price, qty, price * qty];
    });
    let discount = 0,
      free = false,
      code = null;
    if (b.promo) {
      const { promo, message } = checkPromo(str(b.promo, 24));
      check(promo, message);
      check(
        subtotal >= promo.min_subtotal,
        "Promokod uchun summa yetarli emas",
      );
      if (promo.type === "percent")
        discount = Math.round((subtotal * int(promo.value, 0, 100)) / 100);
      else free = true;
      code = promo.code;
      db.prepare(
        "UPDATE promo_codes SET used_count=used_count+1 WHERE code=?",
      ).run(code);
    }
    const fee =
      !delivery || free || (r.free && subtotal - discount >= r.free)
        ? 0
        : r.fee;
    const total = subtotal - discount + fee;
    check(total === b.total, "Summa o‘zgardi. Qayta tekshiring", 409);
    const day = local().day,
      seq = db
        .prepare(
          "SELECT COALESCE(MAX(order_seq),0)+1 n FROM orders WHERE order_day=?",
        )
        .get(day).n;
    const number = day.replaceAll("-", "") + "-" + String(seq).padStart(3, "0"),
      now = nowIso();
    const id = db
      .prepare(
        `INSERT INTO orders(public_token,order_day,order_seq,order_number,customer_name,phone,address,entrance,lat,lng,comment,payment_method,subtotal,discount,delivery_fee,total,promo_code,created_at,updated_at,owner,request_key,digest,mode)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .run(
        token(),
        day,
        seq,
        number,
        name,
        phone,
        address,
        entrance,
        lat,
        lng,
        comment,
        "naqd",
        subtotal,
        discount,
        fee,
        total,
        code,
        now,
        now,
        owner,
        b.key,
        digest,
        mode,
      ).lastInsertRowid;
    const insert = db.prepare(
      "INSERT INTO order_items(order_id,product_id,product_name,size_label,unit_price,qty,line_total) VALUES(?,?,?,?,?,?,?)",
    );
    lines.forEach((line) => insert.run(id, ...line));
    return { id };
  });
}
function transition(id, { status, reason }, owner) {
  return tx(() => {
    const o = db.prepare("SELECT * FROM orders WHERE id=?").get(int(id, 1));
    check(o && (!owner || o.owner === owner), "Topilmadi", 404);
    const path = [
      "new",
      "accepted",
      "preparing",
      "ready",
      ...(o.mode === "delivery" ? ["delivering"] : []),
      "done",
    ];
    const before = o.ready && o.status === "preparing" ? "ready" : o.status;
    const cancel = status === "cancelled";
    check(
      path.includes(before) &&
        before !== "done" &&
        (cancel
          ? !owner || before === "new"
          : !owner && status && path[path.indexOf(before) + 1] === status),
      "Holat o‘zgargan. Qayta tekshiring",
      409,
    );
    db.prepare(
      "UPDATE orders SET status=?,ready=?,cancel_reason=?,updated_at=? WHERE id=?",
    ).run(
      status === "ready" ? "preparing" : status,
      Number(status === "ready"),
      cancel ? (owner ? "Mijoz bekor qildi" : str(reason, 200)) : null,
      nowIso(),
      id,
    );
    return o.owner;
  });
}
module.exports = { orders, create, transition };
