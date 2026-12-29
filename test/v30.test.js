const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const start = require("./fixture");
let site, cookie;
async function call(endpoint, body, auth = cookie) {
  const r = await fetch(site.url + "/api/" + endpoint, {
    method: body ? "POST" : "GET",
    headers: { cookie: auth || "", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return {
    status: r.status,
    data: await r.json(),
    cookie: r.headers.get("set-cookie")?.split(";")[0],
  };
}
before(async () => {
  site = await start();
  cookie = (
    await call("admin/login", { ...site.credentials, username: " tester " })
  ).cookie;
  assert.ok(cookie);
});
after(async () => site?.close());

const { randomUUID } = require("node:crypto");
const item = { id: 1, sizeId: 1, price: 45000, qty: 1 };
const order = (more = {}) => ({
  key: randomUUID(),
  phone: "+998901112233",
  name: "Test",
  mode: "delivery",
  payment: "naqd",
  address: "Beruniy test",
  items: [item],
  total: 45000,
  ...more,
});
const promo = (more = {}) =>
  call("admin/catalog", {
    action: "promo",
    code: "ONCE",
    type: "percent",
    value: 20,
    minimum: 10000,
    max_discount: 5000,
    public_announcement: true,
    max_uses: 1,
    per_customer_limit: 1,
    ...more,
  });
const finish = async (id) => {
  for (const status of ["accepted", "preparing", "ready", "delivering", "done"])
    assert.equal(
      (await call("admin/orders/" + id, { status })).status,
      200,
      status,
    );
};
test("Promo quote, privacy, cap, atomic final slot, cancellation and audit totals", async () => {
  const g = (await call("menu")).cookie;
  assert.equal((await promo({ value: 101 })).status, 400);
  assert.equal(
    (await promo({ code: "PRIVATE", public_announcement: false })).status,
    200,
  );
  assert.equal(
    (await promo({ scope_product_ids: [1], scope_category_ids: [1] })).status,
    200,
  );
  const menu = (await call("menu")).data;
  assert.ok(!JSON.stringify(menu).includes("PRIVATE"));
  const quote = async (b) =>
    (await call("promo/quote", order({ code: "ONCE", ...b }), g)).data;
  const q = await quote();
  assert.equal(q.selected.discount, 5000);
  assert.ok(!JSON.stringify(q).includes("PRIVATE"));
  assert.equal((await quote({ code: "PRIVATE" })).selected.total, 40000);
  assert.equal(
    (await quote({ code: "BAD" })).selected.message.length > 0,
    true,
  );
  assert.equal(
    (await call("promo/quote", order({ items: [{ ...item, price: 1 }] }), g))
      .status,
    409,
  );
  const buy = () => call("orders", order({ promo: "ONCE", total: 40000 }), g);
  const race = await Promise.all([buy(), buy(), buy()]);
  assert.equal(race.filter((x) => x.status === 201).length, 1);
  assert.equal(
    (await quote()).options.some((x) => x.code === "ONCE"),
    false,
  );
  const id = race.find((x) => x.status === 201).data.id;
  assert.equal((await call("orders/" + id + "/cancel", {}, g)).status, 200);
  const retry = await buy();
  assert.equal(retry.status, 201);
  await finish(retry.data.id);
  const p = (await call("admin/catalog")).data.promos.find(
    (x) => x.code === "ONCE",
  );
  assert.equal(p.metrics.savings, 5000);
  assert.equal(p.metrics.completed, 1);
  assert.equal(p.metrics.cancelled, 1);
  assert.equal(p.used_count, 1);
  assert.equal(
    (await call("admin/finance?group=month")).data.promos[0].revenue,
    40000,
  );
});
test("Campaign draft, activation, fixed, minimum delta, edit, scope, pause, archive", async () => {
  const g = (await call("menu")).cookie,
    code = "FIXED";
  const data = {
    code,
    type: "fixed",
    value: 3000,
    minimum: 50000,
    announce: false,
  };
  assert.equal((await promo({ ...data, active: false })).status, 200);
  const id = (await call("admin/catalog")).data.promos.find(
    (x) => x.code === code,
  ).id;
  const q = async () =>
    (await call("promo/quote", order({ code }), g)).data.selected;
  assert.ok((await q()).message);
  const toggle = () => call("admin/catalog", { action: "promo-pause", id });
  await toggle();
  assert.equal((await q()).missing, 5000);
  await promo({ ...data, id, minimum: 0, scope_product_ids: [2] });
  assert.ok((await q()).message);
  await promo({ ...data, id, minimum: 0 });
  assert.equal((await q()).savings, 3000);
  await toggle();
  assert.ok((await q()).message);
  await call("admin/catalog", { action: "promo-archive", id });
  assert.ok((await q()).message);
});
test("Authenticated bonus, idempotency, cost history, manual expense, refund and privacy", async () => {
  const g = (await call("menu")).cookie,
    phone = "+998907771111";
  const otp = await call("customer/request-code", { phone }, g);
  const user =
    (
      await call(
        "customer/verify",
        { name: "Test", phone, code: otp.data.devCode },
        g,
      )
    ).cookie +
    "; " +
    g;
  const wallet = async () => (await call("wallet", undefined, user)).data;

  const biz = (b) => call("admin/business", b);
  assert.equal((await call("admin/finance", undefined, g)).status, 401);
  assert.equal((await call("wallet", undefined, g)).status, 401);
  assert.equal((await wallet()).balance, 0);
  assert.equal(
    (await call("orders", order({ bonus: 100, total: 44900 }), user)).status,
    409,
  );
  assert.equal(
    (
      await biz({
        action: "loyalty",
        enabled: true,
        percent: 10,
        minimum: 10000,
        cap: 30,
        days: 30,
      })
    ).status,
    200,
  );
  await biz({ action: "cost", id: 1, cost: 11000 });
  assert.ok(!JSON.stringify((await call("menu")).data).includes("unit_cost"));
  const b = order({ phone });
  const first = await call("orders", b, user);
  assert.equal(first.status, 201);
  assert.equal((await call("orders", b, user)).status, 200);
  const id = first.data.id;
  const finance = async () =>
    (await call("admin/finance")).data.rows[0] || {
      revenue: 0,
      cost: 0,
      net: 0,
    };
  const before = await finance();
  await finish(id);
  assert.equal(
    (await call("admin/orders/" + id, { status: "done" })).status,
    409,
  );
  assert.equal((await wallet()).balance, 4500);
  await biz({ action: "cost", id: 1, cost: 100 });
  const day = require("../server/services/settings").local().day;
  assert.equal(
    (
      await biz({
        action: "expense",
        day,
        amount: 5000,
        category: "packaging",
        note: "box",
      })
    ).status,
    200,
  );
  const sale = await finance();
  assert.equal(sale.net - before.net, 29000);
  assert.equal(sale.cost - before.cost, 11000);
  const next = await call(
    "orders",
    order({ phone, bonus: 4500, total: 40500 }),
    user,
  );
  assert.equal(next.status, 201);
  assert.equal((await wallet()).balance, 0);
  await call("orders/" + next.data.id + "/cancel", {}, user);
  assert.equal((await wallet()).balance, 4500);
  assert.equal(
    (await call("admin/orders/" + id, { status: "refund", reason: "full" }))
      .status,
    200,
  );
  assert.equal((await wallet()).balance, 0);
  assert.equal((await finance()).revenue, before.revenue);
  const addr = { action: "address", consent: true, address: "Test 123" };
  const saved = await call("customer/profile", addr, user);
  const addressId = saved.data.customer.addresses[0].id;
  const updated = await call(
    "customer/profile",
    { ...addr, id: addressId, address: "Test 321" },
    user,
  );
  assert.equal(updated.data.customer.addresses.length, 1);
  assert.equal(updated.data.customer.addresses[0].address, "Test 321");
  const uid = (await call("customer/me", undefined, user)).data.customer.id;
  assert.equal(
    (await biz({ action: "adjust", id: uid, amount: -10, reason: "test" }))
      .status,
    400,
  );
  assert.equal(
    (await biz({ action: "adjust", id: uid, amount: 100, reason: "test" }))
      .status,
    200,
  );
  assert.equal((await wallet()).balance, 100);
});
test("Expiry consumes only unspent lots", () => {
  const { balance } = require("../server/services/business");
  const rows = [
    { amount: 50, at: "1", expires: "4" },
    { amount: -20, at: "2" },
    { amount: 25, at: "3" },
  ];
  assert.equal(balance(rows, "3"), 55);
  assert.equal(balance(rows, "4"), 25);
});
test("Bundle prices, hidden components, eligibility for deletion", async () => {
  const g = (await call("menu")).cookie;
  const image = await fetch(site.url + "/api/admin/upload", {
    method: "POST",
    headers: { cookie, "content-type": "image/webp" },
    body: require("node:fs").readFileSync("public/assets/logo.webp"),
  });
  const definition = {
    action: "product",
    category_id: 1,
    name: "QA combo",
    description: "Test",
    ingredients: "",
    image: (await image.json()).image,
    sizes: [{ label: "Set", price: 70000 }],
    bundle: { parts: [{ sizeId: 1, qty: 2 }] },
  };
  assert.equal((await call("admin/catalog", definition)).status, 200);
  const combo = async () =>
    (await call("menu")).data.products.find((p) => p.name === "QA combo");
  const p = await combo();
  assert.equal(p.original, 90000);
  const buy = (price) =>
    call(
      "orders",
      order({
        items: [{ id: p.id, sizeId: p.sizes[0].id, price, qty: 1 }],
        total: price,
      }),
      g,
    );
  assert.equal((await buy(60000)).status, 409);
  assert.equal((await buy(70000)).status, 201);
  assert.equal(
    (await call("admin/catalog", { action: "delete-combo", id: p.id })).status,
    400,
  );
  await call("admin/catalog", { action: "archive", id: 1 });
  assert.equal(await combo(), undefined);
  assert.equal((await buy(70000)).status, 409);
  await call("admin/catalog", { action: "archive", id: 1 });
});
test("Holiday, next opening, forced closure and uninterrupted browsing", async () => {
  const { local, calendarStatus } = require("../server/services/settings");
  const week = Array.from({ length: 7 }, () => ({
    start: "18:00",
    end: "02:00",
  }));
  const rules = {
    action: "calendar",
    override: "auto",
    week,
    special: [{ day: "2026-12-30", closed: true }],
    message: "Dam",
  };
  const r = { open: true, delivery: true };
  calendarStatus(r, rules, Date.parse("2026-12-30T01:00+05:00"));
  assert.equal(r.reason, "Dam");
  assert.equal(local(r.nextOpening).day, "2026-12-31");
  assert.equal(
    (await call("admin/business", { ...rules, override: "closed" })).status,
    200,
  );
  const menu = await call("menu");
  assert.ok(menu.data.products.length > 0);
  assert.equal(menu.data.restaurant.reason, "Dam");
  assert.equal((await call("orders", order(), menu.cookie)).status, 409);
  await call("admin/business", { ...rules, override: "off" });
});

test("Role boundaries, invalid schedules, promo rankings and scoped eligibility", async () => {
  const g = (await call("menu")).cookie;
  for (const path of [
    "admin/business",
    "admin/wallet/1",
    "admin/finance?csv=1",
    "admin/android",
  ]) {
    assert.equal((await call(path, undefined, g)).status, 401);
  }
  assert.equal(
    (
      await call(
        "admin/business",
        { action: "adjust", id: 1, amount: 900, reason: "bad" },
        g,
      )
    ).status,
    401,
  );
  assert.equal(
    (await promo({ code: "INVALID", starts_at: "2027-02-30T12:00" })).status,
    400,
  );
  assert.equal(
    (await promo({ code: "INVALID", scope_product_ids: [1, 1] })).status,
    400,
  );
  assert.equal(
    (await promo({ code: "SMALL", type: "fixed", value: 2500 })).status,
    200,
  );
  assert.equal(
    (await promo({ code: "BEST", type: "percent", value: 30 })).status,
    200,
  );
  const opts = (await call("promo/quote", order({ code: "SMALL" }), g)).data;
  assert.equal(opts.selected.savings, 2500);
  assert.equal(opts.options[0].code, "BEST");
  assert.equal(opts.options[0].savings, 5000);
  assert.equal(
    (await call("orders", order({ promo: ["BEST", "SMALL"] }), g)).status,
    400,
  );
  const csv = await fetch(site.url + "/api/admin/finance?csv=1", {
    headers: { cookie },
  });
  assert.match(csv.headers.get("content-type"), /text\/csv/);
  assert.match(await csv.text(), /period,completed,cancelled,revenue/);
});

test("Concurrent guest sessions share a phone quota independent of global capacity", async () => {
  const code = "PHONEQUOTA";
  assert.equal(
    (await promo({ code, max_uses: 0, public_announcement: false })).status,
    200,
  );
  const guests = await Promise.all(
    [1, 2, 3].map(async () => (await call("menu")).cookie),
  );
  const buy = (i, phone) =>
    call("orders", order({ phone, promo: code, total: 40000 }), guests[i]);
  const attempts = await Promise.all([
    buy(0, "+998901110099"),
    buy(1, "+998 90 111 00 99"),
    buy(2, "+998(90)111-00-99"),
  ]);
  assert.deepEqual(attempts.map((a) => a.status).sort(), [201, 400, 400]);
  const first = attempts.findIndex((a) => a.status === 201);
  assert.equal((await buy((first + 1) % 3, "+998901110098")).status, 201);
  const probe = () =>
    call(
      "promo/quote",
      order({ code, phone: "+998901110099" }),
      guests[(first + 2) % 3],
    );
  assert.match((await probe()).data.selected.message, /avval foydalanilgan/i);
  assert.equal(
    (
      await call(
        "orders/" + attempts[first].data.id + "/cancel",
        {},
        guests[first],
      )
    ).status,
    200,
  );
  assert.equal((await probe()).data.selected.savings, 5000);
  assert.equal((await buy((first + 2) % 3, "+998901110099")).status, 201);
});
