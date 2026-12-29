const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { DatabaseSync, backup } = require("node:sqlite");
const start = require("./fixture");
const settings = require("../server/services/settings");
const { DB_PATH } = require("../server/db");
let server, admin, guest, other;
async function req(path, body, cookie = "", type = "application/json") {
  const response = await fetch(server.url + "/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { cookie, "content-type": type },
    body: type === "application/json" ? JSON.stringify(body) : body,
  });
  return {
    status: response.status,
    data: await response.json(),
    cookie: response.headers.get("set-cookie")?.split(";")[0],
  };
}
const checkout = () => ({
  key: randomUUID(),
  name: "Sinov",
  phone: "+998900000000",
  mode: "delivery",
  address: "Sinov 123",
  lat: 41,
  lng: 69,
  comment: "Sinov",
  items: [{ id: 1, sizeId: 1, price: 45000, qty: 2 }],
  total: 90000,
  payment: "naqd",
});
before(async () => {
  server = await start();
  guest = (await req("menu")).cookie;
  other = (await req("menu")).cookie;
  admin = (await req("admin/login", server.credentials)).cookie;
});
after(() => server.close());
test("Official menu, migration rerun, quote-only drinks", async () => {
  if (server.db.schema)
    assert.equal(
      await require("../server/pg-migrate").migrate(server.db),
      "unchanged",
    );
  else require("../server/migrate")();
  const { products, categories } = (await req("menu")).data;
  assert.equal(products.length, 32);
  assert.deepEqual(
    categories.map(
      (c) => products.filter((p) => p.category_id === c.id).length,
    ),
    [12, 3, 2, 3, 5, 3, 4],
  );
  for (const [i, p] of products.entries()) {
    const ref = require("../server/menu.json")[i];
    assert.equal(p.name, ref.name);
    assert.deepEqual(
      p.sizes.map((x) => [x.label, x.price]),
      ref.sizes,
    );
    if (i < 12)
      assert.deepEqual(
        p.sizes.map((s) => s.price),
        [45000, 80000, 100000, 120000],
      );
  }
  assert.equal(products.filter((p) => !p.sizes.length).length, 0);
  assert.equal(
    products.some((p) => /coca-cola|energetik/i.test(p.name)),
    false,
  );
  assert.equal(new Set(products.map((p) => p.image)).size, 32);
});
test("Protected API, CSRF, credentials", async () => {
  assert.equal((await req("admin/orders")).status, 401);
  assert.equal((await req("admin/catalog", {}, guest)).status, 401);
  assert.equal(
    (await req("admin/login", { username: "tester", password: "bad" })).status,
    401,
  );
  assert.equal(
    (
      await fetch(server.url + "/api/admin/logout", {
        method: "POST",
        headers: {
          origin: "https://example.org",
          cookie: admin,
          "content-type": "application/json",
        },
        body: "{}",
      })
    ).status,
    403,
  );
});
test("Reject invalid quantities, price, size, location, phone, payment and totals", async () => {
  for (const change of [
    { items: [] },
    { total: 1 },
    { phone: "123" },
    { lat: 98 },
    { payment: "karta" },
    { mode: "other" },
    ...[
      { qty: 0 },
      { qty: 1.1 },
      { qty: 51 },
      { price: 123 },
      { sizeId: 7 },
      { id: 33 },
    ].map((x) => ({ items: [{ ...checkout().items[0], ...x }] })),
  ]) {
    assert.ok(
      (await req("orders", { ...checkout(), ...change }, guest)).status >= 400,
    );
  }
  assert.equal((await req("orders", undefined, guest)).data.length, 0);
});
test("Concurrent retries, privacy, state transitions and persistence", async () => {
  const payload = checkout();
  const responses = await Promise.all([
    req("orders", payload, guest),
    req("orders", payload, guest),
  ]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 201]);
  assert.equal(
    (await req("orders", { ...payload, name: "Other" }, guest)).status,
    409,
  );
  const original = responses.find((r) => r.status === 201).data;
  assert.equal(original.receipt.total, payload.total);
  assert.equal(original.receipt.phone, payload.phone);
  assert.deepEqual(
    (await req("orders/receipt", { key: payload.key }, guest)).data,
    { id: original.id },
  );
  assert.deepEqual(
    (await req("orders/receipt", { key: payload.key }, other)).data,
    { id: null },
  );
  assert.equal(
    (await req("orders/receipt", { key: "bad" }, other)).status,
    400,
  );
  assert.equal((await req("orders", undefined, guest)).data.length, 1);
  assert.equal((await req("orders", undefined, other)).data.length, 0);
  assert.equal((await req("orders/1/cancel", {}, other)).status, 404);
  assert.equal(
    (await req("admin/orders/1", { status: "done" }, admin)).status,
    409,
  );
  if (server.db.schema) {
    const { read, dump } = require("../server/pg-tools");
    const data = read(await dump(server.db));
    assert.equal(data.rows.orders.length, 1);
    const otherConnection = require("../server/postgres").open(
      server.db.schema,
    ).db;
    try {
      assert.equal(
        (await otherConnection.prepare("SELECT count(*) n FROM orders").get())
          .n,
        1,
      );
    } finally {
      await otherConnection.close();
    }
    return;
  }
  const file = DB_PATH + ".backup";
  await backup(server.db, file);
  for (const path of [DB_PATH, file]) {
    const reopened = new DatabaseSync(path, { readOnly: true });
    assert.equal(reopened.prepare("SELECT count(*) n FROM orders").get().n, 1);
    assert.equal(
      reopened.prepare("PRAGMA integrity_check").get().integrity_check,
      "ok",
    );
    reopened.close();
  }
});
test("Telegram only uses mock transport and tolerates failure", async () => {
  const send = require("../server/services/telegram");
  const [o] = (await req("admin/orders", undefined, admin)).data;
  process.env.TELEGRAM_BOT_TOKEN = "mock";
  process.env.TELEGRAM_CHAT_ID = "mock";
  let body;
  try {
    await send(o, async (url, options) => {
      body = JSON.parse(options.body);
      return { ok: true };
    });
    for (const part of [
      "Sinov",
      o.order_number,
      o.phone,
      "41,69",
      "25 cm",
      "90000",
      "naqd",
    ])
      assert.ok(body.text.includes(part));
    await send(o, async () => {
      throw Error("mock");
    });
    assert.equal((await req("orders", undefined, guest)).data.length, 1);
  } finally {
    process.env.TELEGRAM_BOT_TOKEN = "";
    process.env.TELEGRAM_CHAT_ID = "";
  }
});
test("Stop list, pause, busy and closing preserve existing orders", async () => {
  const before = Date.now();
  assert.equal(
    settings.local(Date.parse("2026-11-01T19:00:00Z")).day,
    "2026-11-02",
  );
  for (const period of [30, 60, "today", "tomorrow"])
    assert.ok((await settings.until(period)) > before);
  const action = (period) =>
    req("admin/catalog", { action: "stop", id: 1, period }, admin);
  await action(30);
  assert.equal((await req("orders", checkout(), guest)).status, 409);
  await server.db
    .prepare("UPDATE products SET stop_until=? WHERE id=1")
    .run(before - 1);
  assert.equal((await req("menu")).data.products[0].is_available, true);
  const base = await settings.current();
  await settings.save({ ...base, pause: 30, busy: 60, extra: 15 });
  assert.equal((await settings.current()).minutes, 15);
  assert.equal((await settings.current(before + 3700000)).minutes, 0);
  assert.ok(!(await settings.current(before + 3700000)).reason);
  await settings.save({ ...base, open: false });
  assert.equal((await req("orders", checkout(), guest)).status, 409);
  assert.equal(
    (await req("admin/orders/1", { status: "cancelled", reason: "" }, admin))
      .status,
    400,
  );
  assert.equal(
    (
      await req(
        "admin/orders/1",
        { status: "cancelled", reason: "Sinov" },
        admin,
      )
    ).status,
    200,
  );
  await settings.save(base);
});
test("Upload validation, product creation, banner and archive", async () => {
  const send = (data) => req("admin/upload", data, admin, "image/png");
  assert.equal((await send(Buffer.from("invalid"))).status, 400);
  const picture = await send(
    require("fs").readFileSync("public/assets/logo-1.png"),
  );
  assert.equal(picture.status, 200);
  const post = (body) => req("admin/catalog", body, admin);
  assert.equal((await post({ action: "category", name: "Test" })).status, 200);
  const product = {
    action: "product",
    category_id: 8,
    image: picture.data.image,
    name: "Sinov",
    ingredients: "",
    description: "",
    sizes: [{ label: "Oddiy", price: 10000 }],
  };
  assert.equal((await post(product)).status, 200);
  assert.equal(
    (
      await post({
        action: "banners",
        banners: [
          { image: product.image, title: "Test", subtitle: "", product: 35 },
        ],
      })
    ).status,
    200,
  );
  assert.equal((await req("menu")).data.products.length, 33);
  await post({ action: "archive", id: 35 });
  assert.equal((await req("menu")).data.products.length, 32);
});
test("Promo rollback and single redemption on retry", async () => {
  const post = (body) => req("admin/catalog", body, admin);
  assert.equal(
    (
      await post({
        action: "promo",
        code: "TEST",
        type: "percent",
        value: 10,
        minimum: 0,
        active: true,
      })
    ).status,
    200,
  );
  const order = { ...checkout(), promo: "TEST" };
  assert.equal((await req("orders", order, guest)).status, 409);
  order.total = 81000;
  assert.equal((await req("orders", order, guest)).status, 201);
  assert.equal(
    (
      await req(
        "orders",
        Object.fromEntries(Object.entries(order).reverse()),
        guest,
      )
    ).status,
    200,
  );
  assert.equal(
    (await req("admin/catalog", undefined, admin)).data.promos[0].used_count,
    1,
  );
});
test("Logout invalidates server session", async () => {
  await req("admin/logout", {}, admin);
  assert.equal((await req("admin/catalog", undefined, admin)).status, 401);
});
