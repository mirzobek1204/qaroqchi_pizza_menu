const { db, nowIso, tx, pg } = require("../db");
const { token, hash } = require("./auth");
const { check, str, int, local } = require("./settings");
const { buildMenu, checkPromo } = require("./menu");
function accountOwner(owner) {
  return owner?.startsWith("customer:") ? Number(owner.slice(9)) : null;
}
function owns(o, owner) {
  return o.customer_id != null
    ? accountOwner(owner) === o.customer_id
    : o.owner === owner;
}
async function orders(owner) {
  const account = accountOwner(owner);
  const query = account
    ? " WHERE customer_id=?"
    : owner
      ? " WHERE owner=? AND customer_id IS NULL"
      : "";
  const children = pg
    ? `, (SELECT json_agg(json_build_object('product_name',product_name,'size_label',size_label,'unit_price',unit_price,'qty',qty,'line_total',line_total) ORDER BY i.id) FROM order_items i WHERE i.order_id=o.id) AS items,
 (SELECT json_build_object('rating',rating,'comment',comment,'created_at',r.created_at) FROM order_reviews r WHERE r.order_id=o.id) AS review`
    : "";
  const rows = await db
    .prepare(
      "SELECT id,order_number,customer_name,phone,address,entrance,apartment,landmark,lat,lng,comment,payment_method,status,ready,cancel_reason,subtotal,discount,delivery_fee,total,created_at,updated_at,mode,customer_id,promo_code" +
        children +
        " FROM orders o" +
        query +
        " ORDER BY id DESC",
    )
    .all(...(owner ? [account || owner] : []));
  for (const o of rows)
    if (o.ready && o.status === "preparing") o.status = "ready";
  if (pg || !rows.length) return rows;
  const ids = rows.map((r) => r.id);
  const marks = ids.map(() => "?").join(",");
  const items = await db
    .prepare(
      "SELECT order_id,product_name,size_label,unit_price,qty,line_total FROM order_items WHERE order_id IN (" +
        marks +
        ") ORDER BY id",
    )
    .all(...ids);
  const review = await db
    .prepare(
      "SELECT order_id,rating,comment,created_at FROM order_reviews WHERE order_id IN (" +
        marks +
        ")",
    )
    .all(...ids);
  for (const o of rows) {
    const detail = review.find((r) => r.order_id === o.id);
    o.review = detail
      ? {
          rating: detail.rating,
          comment: detail.comment,
          created_at: detail.created_at,
        }
      : null;
    o.items = items
      .filter((r) => r.order_id === o.id)
      .map(({ order_id, ...rest }) => rest);
  }
  return rows;
}
async function create(owner, b, reqCustomerId = null) {
  return await tx(async () => {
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
    const existing = await db
      .prepare("SELECT id,digest FROM orders WHERE owner=? AND request_key=?")
      .get(owner, b.key);
    if (existing) {
      check(existing.digest === digest, "So‘rov o‘zgargan", 409);
      return { id: existing.id, repeat: true };
    }
    const { restaurant: r, products } = await buildMenu();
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
      entrance = delivery ? str(b.entrance || "", 100, false) : "",
      apartment = delivery ? str(b.apartment || "", 40, false) : "",
      landmark = delivery ? str(b.landmark || "", 160, false) : "";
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
    const customerKey = reqCustomerId
      ? "customer:" + reqCustomerId
      : "phone:" + phone;
    let discount = 0,
      free = false,
      code = null;
    if (b.promo) {
      const { promo, message } = await checkPromo(str(b.promo, 24), {
        customerKey,
        phone,
        products,
        items: b.items,
      });
      check(promo, message);
      check(
        subtotal >= promo.min_subtotal,
        "Promokod uchun summa yetarli emas",
      );
      const eligible = lines.reduce(
        (sum, [id, , , , , amount]) =>
          sum + (promo.eligibleIds.includes(id) ? amount : 0),
        0,
      );
      if (promo.type === "percent")
        discount = Math.round((eligible * int(promo.value, 0, 100)) / 100);
      else if (promo.type === "fixed")
        discount = Math.min(eligible, int(promo.value, 0, 10000000));
      else free = true;
      if (promo.max_discount) discount = Math.min(discount, promo.max_discount);
      code = promo.code;
      const updated = await db
        .prepare(
          "UPDATE promo_codes SET used_count=used_count+1 WHERE code=? AND is_active=1 AND paused=0 AND archived=0 AND (COALESCE(max_uses,0)=0 OR used_count < max_uses)",
        )
        .run(code);
      check(updated.changes === 1, "Promokod limiti tugagan", 409);
    }
    const fee =
      !delivery || free || (r.free && subtotal - discount >= r.free)
        ? 0
        : r.fee;
    const total = subtotal - discount + fee;
    check(total === b.total, "Summa o‘zgardi. Qayta tekshiring", 409);
    const day = local().day,
      seq = (
        await db
          .prepare(
            "SELECT COALESCE(MAX(order_seq),0)+1 n FROM orders WHERE order_day=?",
          )
          .get(day)
      ).n;
    const number = day.replaceAll("-", "") + "-" + String(seq).padStart(3, "0"),
      now = nowIso();
    const id = (
      await db
        .prepare(
          `INSERT INTO orders(public_token,order_day,order_seq,order_number,customer_name,phone,address,entrance,apartment,landmark,lat,lng,comment,payment_method,subtotal,discount,delivery_fee,total,promo_code,created_at,updated_at,owner,request_key,digest,mode,customer_id)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`,
        )
        .get(
          token(),
          day,
          seq,
          number,
          name,
          phone,
          address,
          entrance,
          apartment,
          landmark,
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
          reqCustomerId,
        )
    ).id;
    const placeholders = lines.map(() => "(?,?,?,?,?,?,?)").join(",");
    await db
      .prepare(
        "INSERT INTO order_items(order_id,product_id,product_name,size_label,unit_price,qty,line_total) VALUES " +
          placeholders,
      )
      .run(...lines.flatMap((line) => [id, ...line]));
    if (code)
      await db
        .prepare(
          "INSERT INTO promo_redemptions(promo_id,order_id,owner,customer_key,amount,created_at) SELECT id,?,?,?,?,? FROM promo_codes WHERE code=?",
        )
        .run(
          id,
          owner,
          customerKey,
          free && delivery && !(r.free && subtotal >= r.free)
            ? r.fee
            : discount,
          now,
          code,
        );
    return { id };
  });
}
async function transition(id, { status, reason }, owner) {
  return await tx(async () => {
    const o = await db
      .prepare("SELECT * FROM orders WHERE id=?")
      .get(int(id, 1));
    check(o && (!owner || owns(o, owner)), "Topilmadi", 404);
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
    await db
      .prepare(
        "UPDATE orders SET status=?,ready=?,cancel_reason=?,updated_at=? WHERE id=?",
      )
      .run(
        status === "ready" ? "preparing" : status,
        Number(status === "ready"),
        cancel ? (owner ? "Mijoz bekor qildi" : str(reason, 200)) : null,
        nowIso(),
        id,
      );
    return o.customer_id ? "customer:" + o.customer_id : o.owner;
  });
}
async function review(id, owner, body) {
  const o = await db
    .prepare("SELECT customer_id,owner,status FROM orders WHERE id=?")
    .get(int(id, 1));
  check(o && owns(o, owner), "Topilmadi", 404);
  check(o.status === "done", "Avval buyurtma yakunlanishi kerak", 409);
  check(
    (
      await db
        .prepare(
          "INSERT INTO order_reviews(order_id,rating,comment,created_at) VALUES(?,?,?,?) ON CONFLICT(order_id) DO NOTHING",
        )
        .run(
          id,
          int(body.rating, 1, 5),
          str(body.comment || "", 500, false),
          nowIso(),
        )
    ).changes,
    "Bu buyurtma avval baholangan",
    409,
  );
}
module.exports = { orders, create, transition, review };
