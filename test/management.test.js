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
test("Archive checks permission, atomic bulk updates, restore and product prices", async () => {
  const url = "admin/archive",
    body = { kind: "products", ids: [2, 1], action: "archive" };
  assert.equal((await call(url, body, "")).status, 401);
  assert.equal((await call(url, { ...body, ids: [1, 1] })).status, 400);
  assert.equal((await call(url, body)).status, 200);
  assert.equal((await call("menu")).data.products.length, 30);
  assert.equal((await call(url + "?kind=products&archived=1")).data.length, 2);
  assert.equal((await call(url, { ...body, action: "purge" })).status, 400);
  assert.equal((await call(url, { ...body, action: "restore" })).status, 200);
  assert.equal((await call("menu")).data.products.length, 32);
  assert.equal(
    (await call(url, { kind: "categories", ids: [1], action: "archive" }))
      .status,
    400,
  );
});
test("Only approved releases, no deletion while active, announcements and build counts", async () => {
  const r = {
    action: "create",
    kind: "release",
    title: "1.0.0",
    code: 1,
    size: 100,
    sha256: "0".repeat(64),
    url: "https://github.com/mirzobek1204/Qaroqchi-Pizza-Releases/releases/download/v1.0.0/Qaroqchi-Pizza-v1.0.0.apk",
    text: "Sinov",
  };
  const path = "admin/android";
  assert.equal((await call(path, r, "")).status, 401);
  assert.equal(
    (await call(path, { ...r, url: "https://example.org/app.apk" })).status,
    400,
  );
  assert.equal((await call(path, r)).status, 200);
  const { id } = (await call(path)).data.items[0];
  assert.equal((await call("app/update")).data.release, null);
  assert.equal((await call(path, { action: "activate", id })).status, 200);
  assert.equal((await call("app/update")).data.release.code, 1);
  const del = { action: "archive", kind: "android", ids: [id] };
  assert.equal((await call("admin/archive", del)).status, 400);
  await call(path, { action: "deactivate", id });
  assert.equal((await call("admin/archive", del)).status, 200);
  assert.equal(
    (await call("admin/archive", { ...del, action: "purge" })).status,
    200,
  );
  await call(path, {
    action: "create",
    kind: "news",
    title: "Xabar",
    text: "Test",
  });
  const news = (await call(path)).data.items[0];
  await call(path, { id: news.id, action: "activate" });
  assert.equal((await call("app/update")).data.news.length, 1);
  assert.equal((await call("app/version", { code: 1 })).status, 200);
  assert.equal((await call(path)).data.stats[0].checks, 1);
});
test("Live orders protected, archive preserves customer receipts", async () => {
  const guest = (await call("menu")).cookie;
  const order = {
    mode: "pickup",
    phone: "+998900000000",
    payment: "naqd",
    name: "QA",
    key: crypto.randomUUID(),
    items: [{ id: 1, sizeId: 1, qty: 3, price: 45000 }],
    total: 135000,
  };
  const { id } = (await call("orders", order, guest)).data;
  assert.ok(id);
  const body = { kind: "orders", action: "archive", ids: [id] };
  assert.equal((await call("admin/archive", body)).status, 400);
  await call("orders/" + id + "/cancel", {}, guest);
  assert.equal((await call("admin/archive", body)).status, 200);
  assert.equal((await call("admin/orders")).data.length, 0);
  assert.equal((await call("orders", undefined, guest)).data[0].total, 135000);
  assert.equal(
    (await call("admin/archive", { ...body, action: "restore" })).status,
    200,
  );
  assert.equal((await call("admin/orders")).data.length, 1);
});
test("Password rotation requires the current password and invalidates all sessions", async () => {
  const other = await call("admin/login", site.credentials, "");
  const body = {
    current: site.credentials.password,
    password: crypto.randomUUID(),
  };
  assert.equal((await call("admin/password", body, "")).status, 401);
  assert.equal(
    (await call("admin/password", { ...body, current: "wrong" })).status,
    400,
  );
  assert.equal((await call("admin/password", body)).status, 200);
  for (const token of [other.cookie, cookie])
    assert.equal((await call("admin/orders", undefined, token)).status, 401);
  assert.equal((await call("admin/login", site.credentials, "")).status, 401);
  assert.equal(
    (
      await call(
        "admin/login",
        { ...site.credentials, password: body.password },
        "",
      )
    ).status,
    200,
  );
});
