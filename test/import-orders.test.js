"use strict";
process.env.QP_STRICT_TEST = "1";
const { test, before, after } = require("node:test"),
  assert = require("node:assert/strict"),
  start = require("./fixture");
let site;
before(async () => {
  site = await start();
});
after(async () => site?.close());
const b = {
  lat: 41.691023,
  lng: 60.745908,
  address: "Sinov 12",
  phone: "+998901234567",
  name: "Sinov Testov",
  mode: "delivery",
  payment: "naqd",
  items: [{ id: 1, sizeId: 1, qty: 1, price: 45000 }],
};
function client(guest) {
  const cookies = new Map();
  if (guest) cookies.set("qp_guest", "qp_guest=" + guest);
  return async (path, data) => {
    const res = await fetch(site.url + "/api/" + path, {
      method: data ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        cookie: [...cookies.values()].join("; "),
      },
      body: JSON.stringify(data),
    });
    for (const value of res.headers.getSetCookie())
      cookies.set(value.split("=")[0], value.split(";")[0]);
    return { status: res.status, data: await res.json() };
  };
}
const register = { given: "Sinov", family: "Testov", phone: "901234567" };
test("Import only same-device orders with consent and matching phone, once", async () => {
  const { token, hash } = require("../server/services/auth");
  const guest = token(),
    owner = hash(guest);
  const key = crypto.randomUUID();
  const { id } = await require("../server/services/orders").create(owner, {
    ...b,
    mode: "pickup",
    lat: null,
    lng: null,
    total: 45000,
    key,
  });
  const same = { ...register, importOrders: true };
  const isolated = client(token()),
    denied = client(guest),
    different = client(guest);
  for (const [user, form] of [
    [isolated, same],
    [denied, register],
    [different, { ...same, phone: "905555555" }],
  ]) {
    assert.equal((await user("customer/register", form)).status, 200);
    assert.deepEqual((await user("orders")).data, []);
  }
  const a = client(guest);
  assert.equal((await a("customer/me")).data.canImportOrders, true);
  assert.equal((await a("customer/register", same)).status, 200);
  assert.deepEqual(
    (await a("orders")).data.map((row) => row.id),
    [id],
  );
  const another = client(guest);
  assert.equal((await another("customer/register", same)).status, 200);
  assert.deepEqual((await another("orders")).data, []);
});
