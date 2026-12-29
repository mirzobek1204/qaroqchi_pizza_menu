const { test } = require("node:test");
const assert = require("node:assert/strict");
const { unzipSync, strFromU8 } = require("fflate");
const start = require("./fixture");
const { range } = require("../server/services/reports");
test("Tashkent reporting windows", () => {
  const at = Date.parse("2026-01-31T19:05:00Z");
  for (const [period, days] of [
    ["today", 1],
    ["yesterday", 1],
    ["week", 7],
    ["month", 30],
    ["mtd", 1],
    ["year", 32],
  ])
    assert.equal(range({ period }, at).days, days);
  assert.equal(
    range({ period: "today" }, at).begin,
    "2026-01-31T19:00:00.000Z",
  );
  assert.throws(() =>
    range({ period: "custom", from: "2026-02-29", to: "2026-04-01" }),
  );
});
test("Admin reporting, audit history, paging, review distribution and XLSX contents", async (t) => {
  const app = await start();
  t.after(() => app.close());
  const raw = (path, cookie = "", data) =>
    fetch(app.url + "/api/" + path, {
      method: data ? "POST" : "GET",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify(data),
    });
  const guest = (await raw("menu")).headers.get("set-cookie").split(";")[0];
  const admin = (await raw("admin/login", "", app.credentials)).headers
    .get("set-cookie")
    .split(";")[0];
  const request = async (path, data, status = 200, session = admin) => {
    const r = await raw(path, session, data);
    const v = await r.json();
    assert.equal(r.status, status, path + " " + v.error);
    return v;
  };
  assert.equal((await raw("events")).status, 401);
  for (const path of [
    "events",
    "analytics",
    "report.xlsx",
    "activity",
    "reviews",
    "customers?page=1",
    "orders/1",
  ])
    assert.equal((await raw("admin/" + path, guest)).status, 401, path);
  const order = () => ({
    key: crypto.randomUUID(),
    name: "Report",
    phone: "+998900000000",
    mode: "pickup",
    payment: "naqd",
    items: [{ id: 1, sizeId: 1, qty: 2, price: 45000 }],
    total: 90000,
  });
  const config = (await request("menu")).restaurant;
  await request("admin/settings", {
    ...config,
    name: "Sinov",
    deliveryMinutes: 20,
    minimum: 95000,
  });
  await request("orders", order(), 409, guest);
  await request("admin/settings", config);
  const submit = () => request("orders", order(), 201, guest);
  const { id } = await submit();
  for (const status of ["accepted", "preparing", "ready", "done"])
    await request("admin/orders/" + id, { status });
  await request(
    "orders/" + id + "/review",
    { rating: 4, comment: "Good" },
    200,
    guest,
  );
  await request("admin/orders/" + (await submit()).id, {
    status: "cancelled",
    reason: "QA",
  });
  await submit();
  const d = await request("admin/analytics?period=today");
  assert.deepEqual(
    [
      d.stats.orders,
      d.stats.active,
      d.stats.completed,
      d.stats.cancelled,
      d.stats.average,
      d.stats.pickup,
      d.stats.rating,
    ],
    [3, 1, 1, 1, 90000, 3, 4],
  );
  assert.equal(d.stats.sales[0][0], 90000);
  assert.equal(d.revenue, 90000);
  assert.equal(d.charts.categories[0][1], 90000);
  assert.equal(d.charts.sizes[0][1], 2);
  const day = d.span.from;
  assert.equal(
    (await request("admin/analytics?period=custom&from=" + day + "&to=" + day))
      .sales,
    1,
  );
  assert.equal((await request("admin/analytics?period=yesterday")).sales, 0);
  assert.equal(
    (await request("admin/reviews?rating=4&from=" + day)).rows[0].order_id,
    id,
  );
  assert.equal((await request("admin/reviews?rating=5")).rows.length, 0);
  assert.equal(
    (await request("admin/customers?page=1&segment=returning&q=abc")).length,
    0,
  );
  const [o] = await request(
    "admin/orders?status=done&q=report&mode=pickup&page=1&from=" + day,
  );
  assert.ok(
    o.timeline.done && o.timeline.ready && o.timeline.new && o.items[0].image,
  );
  const response = await raw("admin/report.xlsx?period=today", admin);
  assert.equal(response.status, 200);
  const f = unzipSync(new Uint8Array(await response.arrayBuffer()));
  assert.equal(
    Object.keys(f).filter((name) =>
      /^xl\/worksheets\/sheet\d+\.xml$/.test(name),
    ).length,
    11,
  );
  assert.match(strFromU8(f["xl/styles.xml"]), /UZS/);
  assert.match(strFromU8(f["xl/workbook.xml"]), /Promokodlar/);
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8])
    assert.match(strFromU8(f["xl/worksheets/sheet" + n + ".xml"]), />90000</);
  const log = await request("admin/activity");
  assert.ok(
    log.some((v) => v.action === "order.done" && v.username === "tester"),
  );
  assert.ok(log.some((v) => v.action === "export"));
  const now = new Date().toISOString();
  const key = require("node:crypto").randomBytes(32).toString("hex");
  const { id: customerId } = await app.db
    .prepare(
      "INSERT INTO customers(phone,name,created_at,updated_at,verified_at) VALUES(?,?,?,?,?) RETURNING id",
    )
    .get("+998900000000", "Report", now, now, now);
  await app.db
    .prepare(
      "INSERT INTO customer_sessions(hash,customer_id,expires,created_at) VALUES(?,?,?,?)",
    )
    .run(
      require("../server/services/customer").hash(key),
      customerId,
      Date.now() + 60000,
      now,
    );
  const buyer = guest + "; qp_customer=" + key;
  await request("admin/catalog", {
    action: "promo",
    code: "QA10",
    type: "percent",
    value: 10,
    minimum: 0,
    max_uses: 2,
    per_customer_limit: 2,
  });
  await request("admin/catalog", {
    action: "promo",
    code: "QA11",
    type: "percent",
    value: 10,
    minimum: 0,
  });
  for (let n = 0; n < 2; n++) {
    const sale = await request(
      "orders",
      { ...order(), promo: n ? "QA11" : "QA10", total: 81000 },
      201,
      buyer,
    );
    for (const status of ["accepted", "preparing", "ready", "done"])
      await request("admin/orders/" + sale.id, { status });
  }
  const [customer] = await request(
    "admin/customers?page=1&segment=returning&from=" + day,
  );
  assert.deepEqual(
    [customer.total_orders, customer.completed_orders, customer.total_spent],
    [2, 2, 162000],
  );
  const actual = await request("admin/analytics?period=today");
  assert.equal(actual.stats.returning, 1);
  assert.equal(actual.discount, 18000);
  assert.deepEqual(actual.charts.promos.sort(), [
    ["QA10", 1],
    ["QA11", 1],
  ]);
  assert.equal(actual.revenue, 252000);
  const product = (await request("admin/catalog")).products.find(
    (p) => p.id === 1,
  );
  await request("admin/catalog", {
    ...product,
    action: "product",
    name: "New",
    sort_order: 999,
    is_active: true,
    is_featured: true,
    sizes: product.sizes.map((v) => ({ ...v, price: 50000 })),
  });
  const historical = await request("admin/orders/" + id);
  assert.equal(historical.items[0].unit_price, 45000);
  assert.equal(historical.items[0].product_name, product.name);
  assert.equal(
    (await request("admin/catalog")).products.find((p) => p.id === 1)
      .sort_order,
    999,
  );
  if (app.db.schema) {
    const m = require("../server/pg-migrate");
    await m.ready(app.db);
    // An initialized version-one schema must upgrade without changing old orders.
    const { db: legacy } = require("../server/postgres").open(
      app.db.schema + "_v1",
    );
    try {
      await legacy.tx(async (client) => {
        await client.query(
          "CREATE SCHEMA " +
            legacy.schema +
            "; SET LOCAL search_path TO " +
            legacy.schema +
            ",pg_catalog;" +
            require("node:fs").readFileSync(
              "server/migrations/001.sql",
              "utf8",
            ),
        );
        await client.query(
          "CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, checksum TEXT NOT NULL, origin TEXT NOT NULL)",
        );
        await client.query(
          "INSERT INTO schema_migrations VALUES (1,$1,'fresh')",
          [m.checksum],
        );
        await client.query(
          "INSERT INTO settings(key,value) VALUES('legacy','keep')",
        );
      });
      assert.equal(await m.migrate(legacy), "upgraded");
      await m.ready(legacy);
      assert.equal(
        (
          await legacy
            .prepare("SELECT value FROM settings WHERE key='legacy'")
            .get()
        ).value,
        "keep",
      );
    } finally {
      if (/^qaroqchi_qa_[a-f0-9]{24}_v1$/.test(legacy.schema))
        await legacy.query(
          "DROP SCHEMA IF EXISTS " + legacy.schema + " CASCADE",
        );
      await legacy.close();
    }
    assert.equal(await m.migrate(app.db), "unchanged");
  }
});
test("Local WAV alerts have different waveforms with headroom", () => {
  const clips = new Set();
  for (const tone of ["signal", "pulse", "bell"]) {
    const file = require("node:fs").readFileSync(
      "admin/tones/" + tone + ".wav",
    );
    assert.equal(file.toString("ascii", 0, 4), "RIFF");
    const samples = new Int16Array(
      file.buffer,
      file.byteOffset + 44,
      (file.length - 44) / 2,
    );
    assert.ok(samples.length < 3 * file.readUInt32LE(24));
    const peak = samples.reduce((p, v) => Math.max(p, Math.abs(v)), 0);
    assert.ok(peak > 18000 && peak < 30000);
    clips.add(samples.slice(20, 100).join(","));
  }
  assert.equal(clips.size, 3);
});
