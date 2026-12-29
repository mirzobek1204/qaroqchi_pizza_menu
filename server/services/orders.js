const routing = require("./delivery");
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
const { record } = require("./activity");
async function orders(owner, options = {}) {
  const account = accountOwner(owner);
  const query = account
    ? " WHERE customer_id=?"
    : owner
      ? " WHERE owner=? AND customer_id IS NULL"
      : "";
  const args = owner ? [account || owner] : [];
  const conditions = [];
  if (!owner && !options.analytics && !options.window)
    conditions.push("o.visibility='visible'");
  if (!owner && !options.analytics && !options.window && !options.id)
    conditions.push(
      "NOT EXISTS (SELECT 1 FROM archive_entries ar WHERE ar.kind='orders' AND ar.subject=o.id)",
    );
  const bind = (sql, ...values) => {
    conditions.push(sql);
    args.push(...values);
  };
  if (options.id) bind("o.id=?", int(options.id, 1));
  if (options.customer) bind("o.customer_id=?", int(options.customer, 1));
  if (options.feed)
    bind(
      "(o.status NOT IN ('done','cancelled') OR o.id IN (SELECT id FROM orders ORDER BY id DESC LIMIT 36))",
    );
  if (options.window) {
    const [begin, end] = options.window;
    bind(
      "((o.created_at>=? AND o.created_at<?) OR (o.status='done' AND o.updated_at>=? AND o.updated_at<?) OR o.id IN (SELECT order_id FROM order_reviews WHERE created_at>=? AND created_at<?))",
      begin,
      end,
      begin,
      end,
      begin,
      end,
    );
  }
  if (options.from) bind("o.order_day>=?", str(options.from, 10));
  if (options.to) bind("o.order_day<=?", str(options.to, 10));
  if (options.from || options.to)
    require("./reports").range({
      period: "custom",
      from: options.from || options.to,
      to: options.to || options.from,
    });
  if (options.payment) {
    check(options.payment === "naqd");
    bind("o.payment_method=?", options.payment);
  }
  if (options.mode) {
    check(["delivery", "pickup"].includes(options.mode));
    bind("o.mode=?", options.mode);
  }
  if (options.status)
    check(
      [
        "active",
        "new",
        "accepted",
        "preparing",
        "ready",
        "delivering",
        "done",
        "cancelled",
      ].includes(options.status),
    );
  if (options.status === "active") bind("o.status NOT IN ('done','cancelled')");
  else if (options.status === "ready") bind("o.ready=1");
  else if (options.status)
    bind("o.status=? AND o.ready=0", str(options.status, 20));
  if (options.q) {
    const q = "%" + str(options.q, 90).toLowerCase() + "%";
    bind(
      "(lower(o.customer_name) LIKE ? OR o.phone LIKE ? OR o.order_number LIKE ? OR lower(o.address) LIKE ? OR EXISTS(SELECT 1 FROM order_items i WHERE i.order_id=o.id AND lower(i.product_name) LIKE ?))",
      q,
      q.replace(/ /g, ""),
      q,
      q,
      q,
    );
  }
  const where = conditions.length
    ? (query ? " AND " : " WHERE ") + conditions.join(" AND ")
    : "";
  const paging = options.page ? " LIMIT 21 OFFSET ?" : "";
  if (paging) args.push((int(options.page, 1, 1000000) - 1) * 20);
  const children = pg
    ? `, (SELECT json_agg(json_build_object('product_id',i.product_id,'variant',i.variant,'components',i.components,'product_name',product_name,'size_label',size_label,'unit_price',unit_price,'qty',qty,'line_total',line_total) ORDER BY i.id) FROM order_items i WHERE i.order_id=o.id) AS items,
 (SELECT json_build_object('rating',rating,'comment',comment,'created_at',r.created_at) FROM order_reviews r WHERE r.order_id=o.id) AS review`
    : "";
  const selected = options.analytics
    ? "id,created_at,updated_at,mode,status,ready,total,customer_id,bonus_used"
    : "";
  const rows = await db
    .prepare(
      "SELECT " +
        (selected ||
          "distance_meters,drive_seconds,prep_minutes,travel_minutes,id,order_number,customer_name,phone,address,entrance,apartment,landmark,lat,lng,comment,payment_method,status,ready,cancel_reason,subtotal,discount,delivery_fee,total,created_at,updated_at,mode,customer_id,promo_code,bonus_used,refunded") +
        (!owner && !options.analytics
          ? ", CASE WHEN EXISTS (SELECT 1 FROM activity a WHERE a.subject=o.id AND a.action='order_seen') THEN 1 ELSE 0 END AS admin_seen"
          : "") +
        children +
        " FROM orders o" +
        query +
        where +
        " ORDER BY id DESC" +
        paging,
    )
    .all(...args);
  for (const o of rows)
    if (o.ready && o.status === "preparing") o.status = "ready";
  if (!rows.length) return rows;
  const ids = rows.map((r) => r.id);
  // IDs are integers from the database. Use a bound JSON array for long report windows.
  const marks = pg
    ? "SELECT unnest(?::int[])"
    : "SELECT value FROM json_each(?)";
  const bound = pg ? ids : JSON.stringify(ids);
  if (!pg) {
    const items = await db
      .prepare(
        "SELECT order_id,variant,components,product_id,product_name,size_label,unit_price,qty,line_total FROM order_items WHERE order_id IN (" +
          marks +
          ") ORDER BY id",
      )
      .all(bound);
    const review = await db
      .prepare(
        "SELECT order_id,rating,comment,created_at FROM order_reviews WHERE order_id IN (" +
          marks +
          ")",
      )
      .all(bound);
    const reviews = new Map(review.map((r) => [r.order_id, r]));
    const grouped = Map.groupBy(items, (r) => r.order_id);
    for (const o of rows) {
      const detail = reviews.get(o.id);
      o.review = detail
        ? {
            rating: detail.rating,
            comment: detail.comment,
            created_at: detail.created_at,
          }
        : null;
      o.items = (grouped.get(o.id) || []).map(({ order_id, ...rest }) => rest);
    }
  }
  if (!options.analytics) {
    const predicate = options.window
      ? "action='order.new'"
      : "action IN ('order.new','order.accepted','order.preparing','order.ready','order.delivering','order.done','order.cancelled','order.refund') ORDER BY at";
    const events = await db
      .prepare(
        "SELECT subject,action,at,details FROM activity WHERE subject IN (" +
          marks +
          ") AND " +
          predicate,
      )
      .all(bound);
    const index = new Map(rows.map((o) => [o.id, o]));
    for (const event of events) {
      const o = index.get(event.subject);
      o.timeline ??= {};
      o.timeline[event.action.slice(6)] = event.at;
      if (!owner && event.action === "order.new") {
        const saved = JSON.parse(event.details);
        for (const [i, item] of o.items.entries())
          Object.assign(item, saved[i]);
      }
    }
  }
  return rows;
}

function priceCart(b, products) {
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

  check(subtotal <= 2147483647, "Savat summasi juda katta");
  return { lines, subtotal };
}
function discountFor(promo, lines) {
  let discount = 0,
    free = false;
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

  return { discount, free };
}
async function quote(b, customerId) {
  check(b && ["pickup", "delivery"].includes(b.mode));
  const { restaurant: r, products, campaigns } = await buildMenu();
  const { lines, subtotal } = priceCart(b, products);
  const phone = str(b.phone || "", 24, false).replace(/[\s()-]/g, "");
  const customerKey = customerId ? "customer:" + customerId : "phone:" + phone;
  const usage = new Map(
    (
      await db
        .prepare(
          "SELECT pr.promo_id,COUNT(*) n FROM promo_redemptions pr JOIN orders o ON pr.order_id=o.id WHERE o.status<>'cancelled' AND (pr.customer_key=? OR o.phone=?) GROUP BY pr.promo_id",
        )
        .all(customerKey, phone)
    ).map((x) => [x.promo_id, x.n]),
  );
  const baseline =
    b.mode === "pickup" || (r.free && subtotal >= r.free) ? 0 : r.fee;
  const calculate = async (code, row) => {
    const result = await checkPromo(code, {
      row,
      customerKey,
      phone,
      usage,
      products,
      items: b.items,
    });
    if (!result.ok) return { code, message: result.message };
    const { promo } = result;
    const missing = promo.min_subtotal - subtotal;
    if (missing > 0)
      return {
        code,
        missing,
        message: "Ushbu promokod uchun minimal buyurtma summasi yetarli emas.",
      };
    const { discount, free } = discountFor(promo, lines);
    const fee =
      b.mode === "pickup" || free || (r.free && subtotal - discount >= r.free)
        ? 0
        : r.fee;
    const savings = discount + baseline - fee;
    return {
      code,
      promo,
      discount,
      fee,
      subtotal,
      total: subtotal - discount + fee,
      savings,
      ...(savings <= 0 &&
      !(r.routing && b.mode === "delivery" && (free || discount > 0))
        ? { message: "Bu savatda qo‘shimcha chegirma yo‘q" }
        : {}),
    };
  };
  const options = await Promise.all(campaigns.map((c) => calculate(c.code, c)));
  const code = b.code ? str(b.code, 24).toUpperCase() : "";
  const selected = code
    ? options.find((c) => c.code === code) || (await calculate(code))
    : null;
  return {
    options: options.sort((a, b) => (b.savings || 0) - (a.savings || 0)),
    selected,
  };
}
async function deliveryQuote(b, customerId, session) {
  const { restaurant: r, products } = await buildMenu();
  check(
    b.mode === "delivery" && r.delivery && r.routing,
    "Yetkazishni tekshiring",
    409,
  );
  const { subtotal } = priceCart(b, products);
  const offer = b.promo
    ? (await quote({ ...b, code: b.promo }, customerId)).selected
    : null;
  check(!offer || offer.promo, offer?.message);
  const path = await routing.route(r, b);
  return routing.issue(
    session,
    r,
    b,
    path,
    subtotal,
    offer?.discount || 0,
    offer?.promo.type === "free_delivery",
    offer?.promo.revision,
  );
}
async function create(owner, b, reqCustomerId = null, session = owner) {
  return await tx(async () => {
    check(b && typeof b === "object" && !Array.isArray(b));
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
    // Run under the existing transaction lock, after idempotency recovery
    // and before any counters, promotion or bonus balances are changed.
    const active = await db
      .prepare(
        "SELECT id FROM orders WHERE " +
          (reqCustomerId != null
            ? "customer_id=?"
            : "owner=? AND customer_id IS NULL") +
          " AND status NOT IN ('done','cancelled','rejected','refunded') ORDER BY id DESC LIMIT 1",
      )
      .get(reqCustomerId ?? owner);
    if (active)
      throw Object.assign(
        new Error(
          "Faol buyurtmangiz bor. Yangi buyurtma berish uchun avvalgi buyurtma yakunlanishini kuting.",
        ),
        {
          status: 409,
          safe: true,
          code: "ACTIVE_ORDER",
          activeOrderId: active.id,
        },
      );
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
    const { lines, subtotal } = priceCart(b, products);
    const customerKey = reqCustomerId
      ? "customer:" + reqCustomerId
      : "phone:" + phone;
    let discount = 0,
      free = false,
      code = null,
      revision = 0;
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
      ({ discount, free } = discountFor(promo, lines));
      code = promo.code;
      revision = promo.revision;
      const updated = await db
        .prepare(
          "UPDATE promo_codes SET used_count=used_count+1 WHERE code=? AND is_active=1 AND paused=0 AND archived=0 AND (COALESCE(max_uses,0)=0 OR used_count < max_uses)",
        )
        .run(code);
      check(updated.changes === 1, "Promokod limiti tugagan", 409);
    }
    const fee =
      delivery && r.routing
        ? routing.validate(session, r, b, subtotal, discount, free, revision)
        : !delivery || free || (r.free && subtotal - discount >= r.free)
          ? 0
          : r.fee;
    check(
      subtotal >= r.minimum,
      "Minimal buyurtma " + r.minimum + " so‘m",
      409,
    );
    const biz = require("./business");
    const used = b.bonus ?? 0;
    const { reward, days } = await biz.reserve(
      reqCustomerId,
      used,
      subtotal - discount,
    );
    const total = subtotal - discount - used + fee;
    check(total <= 2147483647, "Buyurtma summasi juda katta");
    check(total === b.total, "Summa o‘zgardi. Qayta tekshiring", 409);
    const now = nowIso(),
      day = local(Date.parse(now)).day,
      seq = (
        await db
          .prepare(
            "SELECT COALESCE(MAX(order_seq),0)+1 n FROM orders WHERE order_day=?",
          )
          .get(day)
      ).n;
    const number = day.replaceAll("-", "") + "-" + String(seq).padStart(3, "0");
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
    await db
      .prepare(
        "UPDATE orders SET distance_meters=?,drive_seconds=?,prep_minutes=?,travel_minutes=? WHERE id=?",
      )
      .run(
        delivery && r.routing ? b.deliveryQuote.meters : null,
        delivery && r.routing ? b.deliveryQuote.seconds : null,
        r.minutes || null,
        delivery
          ? r.deliveryMinutes ||
              (r.routing ? Math.ceil(b.deliveryQuote.seconds / 60) : null)
          : null,
        id,
      );
    if (used || reward)
      await db
        .prepare(
          "UPDATE orders SET bonus_used=?,reward=?,reward_days=? WHERE id=?",
        )
        .run(used, reward, days, id);
    await biz.post(reqCustomerId, id, "redeem", -used);
    const variants = b.items.map((x) => x.sizeId);
    const costs = new Map(
      (
        await db
          .prepare(
            "SELECT id,unit_cost FROM product_sizes WHERE id IN (" +
              variants.map(() => "?").join(",") +
              ")",
          )
          .all(...variants)
      ).map((x) => [x.id, x.unit_cost]),
    );
    const placeholders = lines.map(() => "(?,?,?,?,?,?,?,?,?,?)").join(",");
    await db
      .prepare(
        "INSERT INTO order_items(order_id,variant,cost,components,product_id,product_name,size_label,unit_price,qty,line_total) VALUES " +
          placeholders,
      )
      .run(
        ...lines.flatMap((line, i) => [
          id,
          variants[i],
          costs.get(variants[i]) ?? null,
          products.find((p) => p.id === line[0]).components || null,
          ...line,
        ]),
      );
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
            ? r.routing
              ? routing.tariff(r, b.deliveryQuote.meters, subtotal).fee
              : r.fee
            : discount,
          now,
          code,
        );
    await record(
      "order.new",
      id,
      null,
      lines.map(([pid]) => {
        const p = products.find((p) => p.id === pid);
        return { category: p.category, image: p.image };
      }),
      now,
    );
    return {
      id,
      receipt: {
        id,
        order_number: number,
        created_at: now,
        status: "new",
        mode,
        total,
        subtotal,
        discount,
        bonus_used: used,
        delivery_fee: fee,
        distance_meters: delivery && r.routing ? b.deliveryQuote.meters : null,
        drive_seconds: delivery && r.routing ? b.deliveryQuote.seconds : null,
        customer_name: name,
        phone,
        address,
        entrance,
        apartment,
        landmark,
        lat,
        lng,
        comment,
        payment_method: "naqd",
        items: lines.map(
          (
            [product_id, product_name, size_label, unit_price, qty, line_total],
            i,
          ) => ({
            variant: b.items[i].sizeId,
            components:
              products.find((p) => p.id === product_id).components || null,
            product_id,
            product_name,
            size_label,
            unit_price,
            qty,
            line_total,
          }),
        ),
      },
    };
  });
}
async function transition(id, { status, reason }, owner, adminId) {
  return await tx(async () => {
    const o = await db
      .prepare("SELECT * FROM orders WHERE id=?")
      .get(int(id, 1));
    check(
      o && (owner ? owns(o, owner) : o.visibility === "visible"),
      "Topilmadi",
      404,
    );
    const path = [
      "new",
      "accepted",
      "preparing",
      "ready",
      ...(o.mode === "delivery" ? ["delivering"] : []),
      "done",
    ];
    const before = o.ready && o.status === "preparing" ? "ready" : o.status;
    const refund =
      status === "refund" && before === "done" && !owner && !!adminId;
    const cancel = status === "cancelled" || refund;
    check(
      refund ||
        (path.includes(before) &&
          before !== "done" &&
          (cancel
            ? !owner || before === "new"
            : !owner && status && path[path.indexOf(before) + 1] === status)),
      "Holat o‘zgargan. Qayta tekshiring",
      409,
    );
    await db
      .prepare(
        "UPDATE orders SET status=?,ready=?,cancel_reason=?,updated_at=? WHERE id=?",
      )
      .run(
        refund ? "cancelled" : status === "ready" ? "preparing" : status,
        Number(status === "ready"),
        cancel ? (owner ? "Mijoz bekor qildi" : str(reason, 200)) : null,
        nowIso(),
        id,
      );
    if (refund)
      await db.prepare("UPDATE orders SET refunded=1 WHERE id=?").run(id);
    await require("./business").settle(o, status);
    if (cancel && o.promo_code)
      await db
        .prepare(
          "UPDATE promo_codes SET used_count=CASE WHEN used_count>0 THEN used_count-1 ELSE 0 END WHERE id=(SELECT promo_id FROM promo_redemptions WHERE order_id=?)",
        )
        .run(id);
    await record("order." + status, id, adminId);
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
module.exports = { deliveryQuote, quote, orders, create, transition, review };
