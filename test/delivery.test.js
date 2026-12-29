const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const start = require("./fixture");
test("Server quotes road distance, enforces fee and radius, persists distance, and honors free threshold", async () => {
  const app = await start();
  const realFetch = global.fetch;
  let routeCalls = 0;
  global.fetch = async (url, options) => {
    const value = String(url);
    if (!value.startsWith("https://routing.openstreetmap.de/"))
      return realFetch(url, options);
    routeCalls++;
    const distance = value.includes("60.9,") ? 15000 : 3401;
    return new Response(
      JSON.stringify({
        code: "Ok",
        routes: [{ distance }],
        waypoints: [{ distance: 5 }, { distance: 8 }],
      }),
    );
  };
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
    const initial = await require("../server/services/settings").current();
    assert.equal(
      (
        await call(
          "admin/settings",
          {
            ...initial,
            fee: 5000,
            free: 80000,
            deliveryPerKm: 2500,
            deliveryMaxKm: 10,
            restaurantLat: 41.68721,
            restaurantLng: 60.739834,
          },
          admin,
        )
      ).status,
      200,
    );
    const a = (await call("menu")).cookie;
    const location = { mode: "delivery", lat: 41.69, lng: 60.75 };
    const quote = await call("delivery/quote", location, a);
    assert.deepEqual(quote.data, { meters: 3401, fee: 10000, pending: false });
    const body = {
      ...location,
      key: randomUUID(),
      name: "QA",
      phone: "+998901234567",
      address: "Sinov ko‘chasi",
      payment: "naqd",
      items: [{ id: 1, sizeId: 1, qty: 1, price: 45000 }],
      total: 45000,
    };
    assert.equal((await call("orders", body, a)).status, 409);
    const order = await call("orders", { ...body, total: 55000 }, a);
    assert.equal(order.status, 201);
    assert.equal(
      (await call("admin/orders/" + order.data.id, undefined, admin)).data
        .delivery_meters,
      3401,
    );
    assert.equal(routeCalls, 1);
    const b = (await call("menu")).cookie;
    const free = await call(
      "orders",
      {
        ...body,
        key: randomUUID(),
        phone: "+998901234568",
        items: [{ id: 1, sizeId: 1, qty: 2, price: 45000 }],
        total: 90000,
      },
      b,
    );
    assert.equal(free.status, 201);
    assert.equal(
      (await call("admin/orders/" + free.data.id, undefined, admin)).data
        .delivery_fee,
      0,
    );
    const outside = await call("delivery/quote", { ...location, lng: 60.9 }, a);
    assert.equal(outside.status, 400);
    assert.equal(
      (await call("delivery/quote", { mode: "delivery" }, a)).status,
      400,
    );
  } finally {
    global.fetch = realFetch;
    await app.close();
  }
});
