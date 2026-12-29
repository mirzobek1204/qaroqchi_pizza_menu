const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const start = require("./fixture");

test("Admin viewing is durable and protected; one redemption per phone per code", async () => {
  const app = await start();
  try {
    async function call(path, data, cookie = "") {
      const r = await fetch(app.url + "/api/" + path, {
        method: data === undefined ? "GET" : "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      return {
        status: r.status,
        data: await r.json(),
        cookie: r.headers.get("set-cookie")?.split(";")[0],
      };
    }
    const admin = (await call("admin/login", app.credentials)).cookie;
    const guest = async () => (await call("menu")).cookie;
    const create = (phone, key = randomUUID()) => ({
      key,
      name: "QA",
      phone,
      mode: "pickup",
      payment: "naqd",
      items: [{ id: 1, sizeId: 1, qty: 1, price: 45000 }],
      promo: "ONEPHONE",
      total: 40000,
    });
    assert.equal(
      (
        await call(
          "admin/catalog",
          {
            action: "promo",
            code: "ONEPHONE",
            type: "fixed",
            value: 5000,
            minimum: 0,
            per_customer_limit: 0,
            public_announcement: true,
          },
          admin,
        )
      ).status,
      200,
    );
    assert.equal(
      (await call("menu")).data.campaigns.find((c) => c.code === "ONEPHONE")
        .per_customer_limit,
      1,
    );
    const a = await guest(),
      b = await guest();
    const race = await Promise.all([
      call("orders", create("+998901234567"), a),
      call("orders", create("+998 90 123 45 67"), b),
    ]);
    assert.equal(race.filter((r) => r.status === 201).length, 1);
    assert.match(
      race.find((r) => r.status !== 201).data.error,
      /avval foydalanilgan/,
    );
    const id = race.find((r) => r.status === 201).data.id;
    assert.equal(
      (await call("admin/orders/" + id, undefined, admin)).data.admin_seen,
      0,
    );
    assert.equal(
      (await call("admin/orders/" + id + "/seen", {}, a)).status,
      401,
    );
    assert.equal(
      (await call("admin/orders/" + id + "/seen", {}, admin)).status,
      200,
    );
    assert.equal(
      (await call("admin/orders/" + id + "/seen", {}, admin)).status,
      200,
    );
    assert.equal(
      (await call("admin/orders?feed=1", undefined, admin)).data.find(
        (o) => o.id === id,
      ).admin_seen,
      1,
    );
    assert.equal(
      (await call("admin/orders/" + id, undefined, admin)).data.status,
      "new",
    );
    assert.equal(
      (await call("admin/activity", undefined, admin)).data.filter(
        (x) => x.action === "order_seen" && x.subject === id,
      ).length,
      1,
    );
    for (const status of ["accepted", "preparing", "ready", "done"])
      assert.equal(
        (await call("admin/orders/" + id, { status }, admin)).status,
        200,
      );
    const same = await call("orders", create("+998901234567"), await guest());
    assert.notEqual(same.status, 201);
    assert.match(same.data.error, /avval foydalanilgan/);
    const other = await call("orders", create("+998901234568"), await guest());
    assert.equal(other.status, 201);
    assert.equal(
      (
        await call(
          "admin/orders/" + other.data.id,
          { status: "cancelled", reason: "QA" },
          admin,
        )
      ).status,
      200,
    );
    assert.equal(
      (await call("orders", create("+998901234568"), await guest())).status,
      201,
    );
  } finally {
    await app.close();
  }
});
