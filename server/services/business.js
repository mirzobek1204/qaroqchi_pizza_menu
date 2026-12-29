"use strict";
const { db, tx, nowIso } = require("../db");
const { randomUUID } = require("node:crypto");
const { int, str, check, local } = require("./settings");
const { range } = require("./reports");
const { record } = require("./activity");
const get = (q, ...args) => db.prepare(q).get(...args);
const all = (q, ...args) => db.prepare(q).all(...args);
const run = (q, ...args) => db.prepare(q).run(...args);
async function config(key) {
  return JSON.parse(
    (await get("SELECT value FROM settings WHERE key=?", key))?.value || "{}",
  );
}
async function save(key, data) {
  await run(
    "INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    key,
    JSON.stringify(data),
  );
}
// FIFO lots expire independently. A reversal of spent credit offsets future earnings.
function balance(rows, now = nowIso()) {
  const lots = [];
  let offset = 0;
  for (const row of rows) {
    if (row.amount > 0) {
      const paid = Math.min(row.amount, offset);
      offset -= paid;
      lots.push({ ...row, left: row.amount - paid });
      continue;
    }
    let left = -row.amount;
    if (row.kind === "reverse") {
      const grant = lots.find(
        (x) => x.kind === "earn" && x.order_id === row.order_id,
      );
      if (grant) {
        left -= grant.left;
        grant.left = 0;
      }
    }
    for (const lot of lots) {
      if (!left) break;
      if (lot.expires && lot.expires <= row.at) continue;
      const used = Math.min(left, lot.left);
      lot.left -= used;
      left -= used;
    }
    offset += left;
  }
  return lots.reduce(
    (n, l) => n + (l.expires && l.expires <= now ? 0 : l.left),
    0,
  );
}
async function wallet(id) {
  const rules = await config("loyalty");
  if (!id) return { enabled: false, balance: 0, history: [] };
  const rows = await all(
    "SELECT order_id,kind,amount,at,expires,reason FROM bonus_ledger WHERE customer_id=? ORDER BY at,id",
    id,
  );
  return { ...rules, balance: balance(rows), history: rows.reverse() };
}
async function post(customer, order, kind, amount, reason = "", days = 0) {
  if (!amount) return;
  const at = nowIso();
  await run(
    "INSERT INTO bonus_ledger(id,customer_id,order_id,kind,amount,reason,at,expires) VALUES(?,?,?,?,?,?,?,?)",
    randomUUID(),
    customer,
    order,
    kind,
    amount,
    reason,
    at,
    days ? new Date(Date.parse(at) + days * 86400000).toISOString() : null,
  );
}
async function reserve(id, used, subtotal) {
  int(used, 0, 2147483647);
  const rules = id ? await config("loyalty") : {};
  if (used)
    check(
      rules.enabled &&
        used <= Math.floor((subtotal * rules.cap) / 100) &&
        used <= (await wallet(id)).balance,
      "Bonus miqdorini tekshiring",
      409,
    );
  return {
    reward:
      rules.enabled && subtotal - used >= rules.minimum
        ? Math.floor(((subtotal - used) * rules.percent) / 100)
        : 0,
    days: rules.days || 0,
  };
}
async function settle(o, status) {
  if (!o.customer_id) return;
  if (status === "done")
    await post(o.customer_id, o.id, "earn", o.reward, "", o.reward_days);
  if (status === "refund")
    await post(o.customer_id, o.id, "reverse", -o.reward);
  if (["cancelled", "refund"].includes(status))
    await post(o.customer_id, o.id, "return", o.bonus_used);
}
function validDay(day) {
  range({ period: "custom", from: day, to: day });
  return day;
}
async function modify(b, admin) {
  check(b && typeof b.action === "string");
  const { action } = b;
  await tx(async () => {
    if (action === "cost") {
      check(
        (
          await run(
            "UPDATE product_sizes SET unit_cost=? WHERE id=?",
            b.cost === null ? null : int(b.cost, 0, 100000000),
            int(b.id, 1),
          )
        ).changes,
      );
    } else if (action === "expense") {
      check(
        ["packaging", "delivery", "operating", "other"].includes(b.category),
      );
      await run(
        "INSERT INTO expenses(id,day,category,amount,note,admin_id,at) VALUES(?,?,?,?,?,?,?)",
        randomUUID(),
        validDay(b.day),
        b.category,
        int(b.amount, 1, 2000000000),
        str(b.note, 200, false),
        admin,
        nowIso(),
      );
    } else if (action === "loyalty") {
      check(typeof b.enabled === "boolean");
      await save("loyalty", {
        enabled: b.enabled,
        percent: int(b.percent, 0, 100),
        minimum: int(b.minimum, 0, 2000000000),
        cap: int(b.cap, 0, 100),
        days: int(b.days, 0, 3650),
      });
    } else if (action === "adjust") {
      const amount = int(b.amount, -10000000, 10000000);
      check(
        amount &&
          (await get("SELECT id FROM customers WHERE id=?", int(b.id, 1))),
      );
      check(
        amount > 0 || (await wallet(b.id)).balance >= -amount,
        "Bonus yetarli emas",
      );
      await post(b.id, null, "manual", amount, str(b.reason, 180));
    } else if (action === "calendar") {
      check(["auto", "open", "closed", "off"].includes(b.override));
      check(
        Array.isArray(b.week) &&
          b.week.length === 7 &&
          Array.isArray(b.special) &&
          b.special.length <= 100,
      );
      const shift = (x) => {
        if (x.closed === true) return { closed: true };
        for (const time of [x.start, x.end])
          check(
            typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time),
            "Ish vaqtini kiriting",
          );
        return { start: x.start, end: x.end };
      };
      const special = b.special.map((x) => ({
        ...shift(x),
        day: validDay(x.day),
      }));
      check(
        new Set(special.map((x) => x.day)).size === special.length,
        "Sana takrorlangan",
      );
      await save("calendar", {
        override: b.override,
        message: str(b.message, 180, false),
        week: b.week.map(shift),
        special,
      });
    } else check(false);
    await record(
      "business." + action,
      ["adjust", "cost"].includes(action) ? b.id : null,
      admin,
      action === "adjust"
        ? { amount: b.amount, reason: b.reason }
        : action === "cost"
          ? { cost: b.cost }
          : {},
    );
  });
}
async function finance(query) {
  const span = range(query);
  const expenses = await all(
    "SELECT day,category,amount,note FROM expenses WHERE day BETWEEN ? AND ? ORDER BY day DESC",
    span.from,
    span.to,
  );
  const orders = await all(
    "SELECT o.id,o.order_number,o.updated_at,o.total,o.bonus_used,o.promo_code,o.discount,o.refunded,o.status,pr.amount AS promo_amount,SUM(CAST(i.qty AS BIGINT)*i.cost) AS cost,COUNT(*)-COUNT(i.cost) AS missing FROM orders o JOIN order_items i ON i.order_id=o.id LEFT JOIN promo_redemptions pr ON pr.order_id=o.id WHERE o.status IN ('done','cancelled') AND o.updated_at>=? AND o.updated_at<? GROUP BY o.id,pr.amount ORDER BY o.updated_at DESC",
    span.begin,
    span.end,
  );
  const buckets = new Map(),
    promos = new Map();
  const bucket = (day) => {
    const period = day.slice(0, query.group === "month" ? 7 : 10);
    if (!buckets.has(period))
      buckets.set(period, {
        period,
        revenue: 0,
        cost: 0,
        expenses: 0,
        bonus: 0,
        discount: 0,
        missing: 0,
        completed: 0,
        cancelled: 0,
        refunds: 0,
      });
    return buckets.get(period);
  };
  for (const o of orders) {
    const row = bucket(local(Date.parse(o.updated_at)).day);
    if (o.status === "done") {
      row.completed++;
      row.revenue += o.total;
      row.bonus += o.bonus_used;
      row.discount += o.promo_amount || o.discount;
    } else {
      row.cancelled++;
      if (o.refunded) row.refunds += o.total;
    }
    if (o.status === "done" || o.refunded) {
      row.cost += o.cost || 0;
      row.missing += o.missing;
    }
    if (o.promo_code) {
      const k = row.period + " " + o.promo_code;
      const p = promos.get(k) || {
        period: row.period,
        code: o.promo_code,
        completed: 0,
        cancelled: 0,
        revenue: 0,
        discount: 0,
      };
      if (o.status === "done") {
        p.completed++;
        p.revenue += o.total;
        p.discount += o.promo_amount || 0;
      } else p.cancelled++;
      promos.set(k, p);
    }
  }
  for (const e of expenses) bucket(e.day).expenses += e.amount;
  const rows = [...buckets.values()]
    .sort((a, b) => b.period.localeCompare(a.period))
    .map((x) => ({
      ...x,
      gross: x.revenue - x.cost,
      net: x.revenue - x.cost - x.expenses,
    }));
  return {
    span,
    rows,
    expenses,
    promos: [...promos.values()].sort((a, b) => b.revenue - a.revenue),
    sales: orders
      .filter((x) => x.status === "done")
      .map((x) => ({ id: x.id, number: x.order_number, total: x.total })),
  };
}
module.exports = {
  config,
  wallet,
  balance,
  post,
  reserve,
  settle,
  finance,
  modify,
};
