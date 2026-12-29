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
const finish = async (id) => {
  for (const status of ["accepted", "preparing", "ready", "delivering", "done"])
    assert.equal(
      (await call("admin/orders/" + id, { status })).status,
      200,
      status,
    );
};
test("One active order per verified account and guest session; atomic conflicts and retry", async () => {
  const guest = async () => (await call("menu")).cookie;
  const g = await guest();
  const phone = "+998909881234";
  const otp = await call("customer/request-code", { phone }, g);
  const login = await call(
    "customer/verify",
    { name: "Race Test", phone, code: otp.data.devCode },
    g,
  );
  assert.equal(login.status, 200);
  const a = login.cookie + "; " + g;
  // Distinct authenticated session for the same customer, like a second phone.
  const { token } = require("../server/services/auth");
  const { createHmac } = require("node:crypto");
  const second = token();
  await site.db
    .prepare(
      "INSERT INTO customer_sessions(hash,customer_id,expires,created_at) VALUES(?,?,?,?)",
    )
    .run(
      createHmac("sha256", process.env.SESSION_SECRET)
        .update(second)
        .digest("hex"),
      login.data.customer.id,
      Date.now() + 86400000,
      new Date().toISOString(),
    );
  const b = "qp_customer=" + second + "; " + (await guest());
  assert.equal(
    (await call("customer/me", undefined, a)).data.customer?.id,
    login.data.customer.id,
    "First session",
  );
  assert.equal(
    (await call("customer/me", undefined, b)).data.customer?.id,
    login.data.customer.id,
    "Second session",
  );
  const payloads = [order({ phone }), order({ phone }), order({ phone })];
  const results = await Promise.all(
    payloads.map((payload, i) => call("orders", payload, i === 1 ? b : a)),
  );
  assert.equal(results.filter((x) => x.status === 201).length, 1);
  const winner = results.findIndex((x) => x.status === 201);
  const id = results[winner].data.id;
  for (const x of results.filter((x) => x.status !== 201)) {
    assert.equal(x.status, 409);
    assert.equal(x.data.code, "ACTIVE_ORDER");
    assert.equal(x.data.activeOrderId, id);
  }
  const retry = await call("orders", payloads[winner], b);
  assert.equal(retry.status, 200);
  assert.equal(retry.data.id, id);
  assert.equal(
    (await call("orders", undefined, a)).data.filter((o) => o.status === "new")
      .length,
    1,
  );
  assert.equal((await call("orders/" + id + "/cancel", {}, b)).status, 200);
  const next = await call("orders", order({ phone }), b);
  assert.equal(next.status, 201);
  await finish(next.data.id);
  assert.equal((await call("orders", order({ phone }), a)).status, 201);
  const guest1 = await guest(),
    guest2 = await guest();
  const guestRace = await Promise.all([
    call("orders", order({ phone }), guest1),
    call("orders", order({ phone }), guest1),
  ]);
  assert.equal(guestRace.filter((x) => x.status === 201).length, 1);
  assert.equal(
    guestRace.find((x) => x.status === 409).data.code,
    "ACTIVE_ORDER",
  );
  // Unverified contact numbers are not account identity: another guest is independent.
  assert.equal((await call("orders", order({ phone }), guest2)).status, 201);
});
