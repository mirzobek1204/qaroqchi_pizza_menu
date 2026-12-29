"use strict";
const { db, pg } = require("../db");
const { check, local } = require("./settings");
const { orders } = require("./orders");
const DAY = 86400000;
const iso = (t) => new Date(t).toISOString();
const midnight = (day) => Date.parse(day + "T00:00:00+05:00");
function range(query, now = Date.now()) {
  const today = local(now).day,
    last = midnight(today);
  const begins = {
    today: last,
    yesterday: last - DAY,
    week: last - 6 * DAY,
    month: last - 29 * DAY,
    mtd: midnight(today.slice(0, 7) + "-01"),
    year: midnight(today.slice(0, 4) + "-01-01"),
  };
  const period = query.period || "week";
  check(
    Object.hasOwn(begins, period) || period === "custom",
    "Davrni tekshiring",
  );
  const date = (value) => {
    check(
      typeof value === "string" &&
        /^\d{4}-\d\d-\d\d$/.test(value) &&
        Number.isFinite(midnight(value)) &&
        local(midnight(value)).day === value,
      "Sanani tekshiring",
    );
    return midnight(value);
  };
  const from = period === "custom" ? date(query.from) : begins[period];
  const end =
    (period === "custom"
      ? date(query.to)
      : period === "yesterday"
        ? last - DAY
        : last) + DAY;
  check(
    end > from && end - from <= 3660 * DAY,
    "Davr 1 kundan 10 yilgacha bo‘lishi kerak",
  );
  return {
    from: local(from).day,
    to: local(end - DAY).day,
    begin: iso(from),
    end: iso(end),
    days: (end - from) / DAY,
  };
}
async function overview(now = Date.now()) {
  const day = local(now).day,
    d = midnight(day),
    month = midnight(day.slice(0, 7) + "-01"),
    year = midnight(day.slice(0, 4) + "-01-01");
  const spans = [
    [d, now, d - DAY, d],
    [d - DAY, d, d - 2 * DAY, d - DAY],
    [d - 6 * DAY, now, d - 13 * DAY, d - 6 * DAY],
    [month, now, midnight(local(month - DAY).day.slice(0, 7) + "-01"), month],
    [year, now, midnight(local(year - DAY).day.slice(0, 4) + "-01-01"), year],
  ];
  const args = [];
  const expressions = spans.flatMap(([start, stop, prev, limit], i) =>
    [
      [start, stop],
      [prev, Math.min(limit, prev + stop - start)],
    ].map(([a, b], j) => {
      args.push(iso(a), iso(b));
      return `COALESCE(SUM(CASE WHEN status='done' AND updated_at>=? AND updated_at<? THEN total ELSE 0 END),0) AS s${i}${j}`;
    }),
  );
  const minutes = pg
    ? "EXTRACT(EPOCH FROM (finish.at::timestamptz-started.at::timestamptz))/60"
    : "(julianday(finish.at)-julianday(started.at))*1440";
  const duration = (a, b) =>
    "(SELECT ROUND(AVG(" +
    minutes +
    ")) FROM activity started JOIN activity finish ON started.subject=finish.subject WHERE started.action='order." +
    a +
    "' AND finish.action='order." +
    b +
    "')";
  const row = await db
    .prepare(
      `SELECT ${expressions.join(",")},${duration("preparing", "ready")} AS prep_avg,${duration("delivering", "done")} AS drive_avg,
 count(*) AS orders,count(CASE WHEN status='done' THEN 1 END) AS completed,count(CASE WHEN status='cancelled' THEN 1 END) AS cancelled,
 count(CASE WHEN mode='delivery' THEN 1 END) AS delivery,coalesce(sum(CASE WHEN status='done' THEN total ELSE 0 END),0) AS revenue,
 (SELECT count(*) FROM customers) AS customers,
 (SELECT count(*) FROM (SELECT customer_id FROM orders WHERE status='done' AND customer_id IS NOT NULL GROUP BY customer_id HAVING count(*)>1) AS loyal) AS returning_count,
 (SELECT count(*) FROM order_reviews) AS reviews,(SELECT coalesce(sum(rating),0) FROM order_reviews) AS stars
 FROM orders`,
    )
    .get(...args);
  return {
    sales: spans.map((_, i) => [row["s" + i + "0"], row["s" + i + "1"]]),
    orders: row.orders,
    active: row.orders - row.completed - row.cancelled,
    completed: row.completed,
    cancelled: row.cancelled,
    avgPrep: row.prep_avg == null ? null : Math.round(row.prep_avg),
    avgDrive: row.drive_avg == null ? null : Math.round(row.drive_avg),
    average: row.completed ? Math.round(row.revenue / row.completed) : null,
    customers: row.customers,
    returning: row.returning_count,
    rating: row.reviews ? row.stars / row.reviews : null,
    reviews: row.reviews,
    delivery: row.delivery,
    pickup: row.orders - row.delivery,
  };
}
const stamp = (value) => {
  const { day, time } = local(Date.parse(value));
  return day + " " + time;
};
const sum = (list, fn) => list.reduce((n, o) => n + fn(o), 0);
function group(list, key, value = () => 1) {
  const m = new Map();
  for (const item of list) {
    const k = key(item);
    m.set(k, (m.get(k) || 0) + value(item));
  }
  return [...m].sort((a, b) => b[1] - a[1]);
}
async function build(query, analytics = false) {
  const span = range(query);
  const inside = (t) => t >= span.begin && t < span.end;
  const list = await orders(null, {
    analytics,
    window: [span.begin, span.end],
  });
  const sales = list.filter((o) => o.status === "done" && inside(o.updated_at));
  const placed = list.filter((o) => inside(o.created_at));
  const reviews = list
    .filter((o) => o.review && inside(o.review.created_at))
    .sort((a, b) => b.review.created_at.localeCompare(a.review.created_at));
  const lines = sales.flatMap((o) => o.items);
  const byTime = (t) =>
    span.days === 1
      ? stamp(t).slice(11, 13) + ":00"
      : stamp(t).slice(0, span.days > 60 ? 7 : 10);
  const series = (list, field, fn) =>
    group(list, (o) => byTime(o[field]), fn).sort(([a], [b]) =>
      a.localeCompare(b),
    );
  const customerOrders = Map.groupBy(
    sales.filter((o) => o.customer_id),
    (o) => o.customer_id,
  );
  const first = customerOrders.size
    ? await db
        .prepare(
          "SELECT DISTINCT customer_id FROM orders WHERE status='done' AND customer_id IS NOT NULL AND updated_at<? AND customer_id IN (SELECT customer_id FROM orders WHERE status='done' AND updated_at>=? AND updated_at<?)",
        )
        .all(span.begin, span.begin, span.end)
    : [];
  const returning = first.length;
  const promo = await db
    .prepare(
      "SELECT o.promo_code AS code,count(*) AS uses,coalesce(sum(p.amount),0) AS amount FROM promo_redemptions p JOIN orders o ON o.id=p.order_id WHERE o.status='done' AND o.updated_at>=? AND o.updated_at<? GROUP BY o.promo_code ORDER BY uses DESC",
    )
    .all(span.begin, span.end);
  const pizzas = lines.filter(
    (i) =>
      /^\d+\s*cm$/i.test(i.size_label) &&
      (!i.category || /pitsa|pizza/i.test(i.category)),
  );
  const charts = {
    revenue: series(sales, "updated_at", (o) => o.total),
    volume: series(placed, "created_at"),
    best: group(
      lines,
      (i) => i.product_name,
      (i) => i.qty,
    ),
    sizes: group(
      pizzas,
      (i) => i.size_label,
      (i) => i.qty,
    ),
    categories: group(
      lines,
      (i) => i.category || "Tarixiy · toifa saqlanmagan",
      (i) => i.line_total,
    ),
    hours: group(placed, (o) => stamp(o.created_at).slice(11, 13) + ":00"),
    modes: group(placed, (o) =>
      o.mode === "pickup" ? "Olib ketish" : "Yetkazish",
    ),
    buyers: [
      ["Birinchi xarid", customerOrders.size - returning],
      ["Qaytgan", returning],
    ],
    ratings: [5, 4, 3, 2, 1].map((n) => [
      n + " ★",
      reviews.filter((o) => o.review.rating === n).length,
    ]),
    promos: promo.map((p) => [p.code, p.uses]),
  };
  return {
    span,
    placed,
    sales,
    lines,
    reviews,
    charts,
    promo,
    customerOrders,
    pizzas,
  };
}
let generation = 0;
const cached = new Map();
function invalidate() {
  generation++;
  cached.clear();
}
async function analytics(query) {
  const key = JSON.stringify([
    generation,
    range(query),
    query.period || "week",
  ]);
  if (cached.has(key)) return cached.get(key);
  if (cached.size >= 16) cached.clear();
  const pending = Promise.all([overview(), build(query, true)]).then(
    ([stats, { span, charts, placed, sales, reviews, promo }]) => ({
      stats,
      span,
      charts,
      placed: placed.length,
      revenue: sum(sales, (o) => o.total),
      sales: sales.length,
      bonus: sum(sales, (o) => o.bonus_used),
      discount: sum(promo, (p) => p.amount),
      rating: reviews.length
        ? sum(reviews, (o) => o.review.rating) / reviews.length
        : null,
      reviewCount: reviews.length,
    }),
  );
  cached.set(key, pending);
  const timeout = setTimeout(() => {
    if (cached.get(key) === pending) cached.delete(key);
  }, 30000);
  timeout.unref();
  try {
    return await pending;
  } catch (e) {
    cached.delete(key);
    throw e;
  }
}
function sheet(name, headers, rows, amounts = []) {
  const columns = headers.map((value, i) => ({
    width: Math.min(
      55,
      Math.max(
        16,
        value.length + 4,
        amounts.includes(i) ? 23 : 0,
        rows.reduce(
          (n, row) => Math.max(n, String(row[i] ?? "").length + 3),
          0,
        ),
      ),
    ),
  }));
  const head = headers.map((value) => ({
    value,
    backgroundColor: "#941228",
    textColor: "#FFFFFF",
    fontWeight: "bold",
    height: 26,
  }));
  const data = rows.map((row, n) =>
    row.map((value, i) => ({
      value: value ?? "",
      backgroundColor: n % 2 ? "#FFF6EE" : "#FFFFFF",
      wrap: true,
      ...(amounts.includes(i) && typeof value === "number"
        ? { format: '#,##0 "UZS"' }
        : {}),
    })),
  );
  return { sheet: name, columns, stickyRowsCount: 1, data: [head, ...data] };
}
async function excel(query) {
  const { default: write } = await import("write-excel-file/node");
  const { span, placed, sales, lines, promo, customerOrders, pizzas } =
    await build(query);
  const sheets = [
    sheet(
      "Xulosa",
      ["Qaroqchi Pizza · Asia/Tashkent", "Qiymat"],
      [
        ["Davr", span.from + " — " + span.to],
        ["Yaratilgan buyurtmalar", String(placed.length)],
        ["Yakunlangan buyurtmalar", String(sales.length)],
        ["Yakunlangan savdo", sum(sales, (o) => o.total)],
        ["Taomlar", sum(sales, (o) => o.subtotal)],
        ["Chegirmalar", sum(sales, (o) => o.discount)],
        ["Ishlatilgan bonus", sum(sales, (o) => o.bonus_used)],
        ["Yetkazish haqi", sum(sales, (o) => o.delivery_fee)],
        [
          "Hisoblash",
          "Savdo yakunlangan sana bo‘yicha. To‘lov va foyda tekshirilmagan.",
        ],
      ],
      [1],
    ),
  ];
  for (const [label, unit] of [
    ["Kunlik", "day"],
    ["Haftalik", "week"],
    ["Oylik", "month"],
    ["Yillik", "year"],
  ]) {
    const key = (o) => {
      const { day, weekday } = local(Date.parse(o.updated_at));
      return unit === "week"
        ? local(midnight(day) - ((weekday + 6) % 7) * DAY).day
        : day.slice(0, { day: 10, month: 7, year: 4 }[unit]);
    };
    const rows = [...Map.groupBy(sales, key)]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => [
        k,
        v.length,
        sum(v, (o) => o.subtotal),
        sum(v, (o) => o.discount),
        sum(v, (o) => o.delivery_fee),
        sum(v, (o) => o.total),
      ]);
    sheets.push(
      sheet(
        label,
        [
          unit === "week" ? "Hafta boshi" : "Davr",
          "Yakunlangan",
          "Taomlar",
          "Chegirmalar",
          "Yetkazish",
          "Savdo",
        ],
        rows,
        [2, 3, 4, 5],
      ),
    );
  }
  const saleSet = new Set(sales);
  const history = [...new Set([...placed, ...sales])].map((o) => [
    o.order_number,
    stamp(o.created_at),
    o.status,
    stamp(o.updated_at),
    o.mode,
    o.customer_name,
    o.phone,
    o.promo_code,
    o.discount,
    o.total,
    saleSet.has(o) ? o.total : 0,
  ]);
  sheets.push(
    sheet(
      "Buyurtmalar",
      [
        "Raqam",
        "Yaratilgan · UZT",
        "Holat",
        "Yangilangan · UZT",
        "Usul",
        "Mijoz",
        "Telefon",
        "Kod",
        "Chegirma",
        "Summa",
        "Davrdagi savdo",
      ],
      history,
      [8, 9, 10],
    ),
  );
  for (const [title, items, field] of [
    ["Mahsulotlar", lines, "product_name"],
    ["Pitsa o‘lchamlari", pizzas, "size_label"],
  ]) {
    sheets.push(
      sheet(
        title,
        ["Nomi", "Dona", "Chegirmadan oldin"],
        [...Map.groupBy(items, (i) => i[field])].map(([k, v]) => [
          k,
          sum(v, (i) => i.qty),
          sum(v, (i) => i.line_total),
        ]),
        [2],
      ),
    );
  }
  sheets.push(
    sheet(
      "Chegirmalar",
      ["Buyurtma", "Yakunlangan · UZT", "Kod", "Chegirma", "Savdo"],
      sales
        .filter((o) => o.promo_code || o.discount)
        .map((o) => [
          o.order_number,
          stamp(o.updated_at),
          o.promo_code,
          o.discount,
          o.total,
        ]),
      [3, 4],
    ),
  );
  sheets.push(
    sheet(
      "Promokodlar",
      ["Kod", "Ishlatilgan", "Jami chegirma"],
      promo.map((p) => [p.code, p.uses, p.amount]),
      [2],
    ),
  );
  sheets.push(
    sheet(
      "Mijozlar",
      [
        "Profil ID",
        "Ism",
        "Yakunlangan",
        "Xarid",
        "O‘rtacha chek",
        "Oxirgi xarid · UZT",
      ],
      [...customerOrders].map(([id, v]) => {
        const total = sum(v, (o) => o.total);
        return [
          id,
          v[0].customer_name,
          v.length,
          total,
          Math.round(total / v.length),
          stamp(
            v
              .map((o) => o.updated_at)
              .sort()
              .at(-1),
          ),
        ];
      }),
      [3, 4],
    ),
  );
  return write(sheets).toBuffer();
}
function pageFilter(query, column) {
  const where = [],
    args = [];
  for (const [key, op, offset] of [
    ["from", ">=", 0],
    ["to", "<", DAY],
  ]) {
    if (query[key]) {
      const day = range({
        period: "custom",
        from: query[key],
        to: query[key],
      }).from;
      where.push(column + op + "?");
      args.push(iso(midnight(day) + offset));
    }
  }
  const page = require("./settings").int(Number(query.page || 1), 1, 1000000);
  return { where, args, offset: (page - 1) * 12 };
}
async function reviews(query) {
  const { where, args, offset } = pageFilter(query, "r.created_at");
  where.push(
    "NOT EXISTS (SELECT 1 FROM archive_entries ar WHERE ar.kind='reviews' AND ar.subject=r.order_id)",
  );
  const condition = where.length ? " WHERE " + where.join(" AND ") : "";
  const distribution = await db
    .prepare(
      "SELECT rating,count(*) AS n FROM order_reviews r" +
        condition +
        " GROUP BY rating",
    )
    .all(...args);
  if (query.rating) {
    where.push("r.rating=?");
    args.push(require("./settings").int(Number(query.rating), 1, 5));
  }
  const rows = await db
    .prepare(
      "SELECT o.order_number,r.order_id,r.rating,r.comment,r.created_at FROM order_reviews r JOIN orders o ON o.id=r.order_id" +
        (where.length ? " WHERE " + where.join(" AND ") : "") +
        " ORDER BY r.created_at DESC,r.order_id DESC LIMIT 13 OFFSET ?",
    )
    .all(...args, offset);
  return { rows, distribution };
}
module.exports = { range, analytics, excel, invalidate, reviews, pageFilter };
