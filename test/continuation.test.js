"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const start = require("./fixture");
const dev = require("../server/services/devsms");
const customer = require("../server/services/customer");
const sms = require("../server/services/sms");
const nativeFetch = global.fetch;
let app, admin;
async function req(path, body, cookie = "") {
  const response = await nativeFetch(app.url + "/api/" + path, {
    method: body ? "POST" : "GET",
    headers: { cookie, origin: app.url, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  return {
    status: response.status,
    data: response.headers.get("content-type").includes("json")
      ? await response.json()
      : await response.text(),
    cookie: response.headers.get("set-cookie")?.split(";")[0],
  };
}
before(async () => {
  app = await start();
  admin = (await req("admin/login", app.credentials)).cookie;
});
after(() => app.close());
const phone = "+998907771111";
test("Mock OTP expiry, attempts, cooldown and parallel requests", async () => {
  const ask = () => req("customer/request-code", { phone });
  const pair = await Promise.all([ask(), ask()]);
  assert.deepEqual(pair.map((x) => x.status).sort(), [200, 429]);
  const code = pair.find((x) => x.status === 200).data.devCode;
  const row = await app.db
    .prepare("SELECT * FROM customer_otps WHERE phone=?")
    .get(phone);
  assert.ok(Math.abs(row.expires - Date.parse(row.created_at) - 180000) < 1000);
  assert.notEqual(row.code_hash, code);
  const verify = (code) =>
    req("customer/verify", { phone, code, name: "Test" });
  for (let i = 0; i < 5; i++)
    assert.equal((await verify("000000")).status, 400);
  assert.equal((await verify(code)).status, 429);
  await app.db
    .prepare("UPDATE customer_otps SET expires=0,attempts=0 WHERE phone=?")
    .run(phone);
  assert.equal((await verify(code)).status, 400);
});
test("DevSMS v1 balance and templates use only injected HTTP transport", async (t) => {
  const prev = process.env.DEVSMS_API_TOKEN;
  process.env.DEVSMS_API_TOKEN = "mock-fixture";
  t.after(() => {
    process.env.DEVSMS_API_TOKEN = prev;
  });
  const requests = [];
  const mock = async (url, options) => {
    requests.push({ url, ...options });
    return Response.json({ success: true, data: { balance: 214 } });
  };
  assert.equal(await dev.balance(mock), 214);
  assert.equal(requests[0].url, "https://devsms.uz/api/v1/balance");
  assert.equal(requests[0].method, "GET");
  for (const registration of [true, false]) {
    await dev.sendOtp(phone, "345678", registration, undefined, mock);
    const r = requests.at(-1);
    assert.equal(r.url, "https://devsms.uz/api/v1/sms");
    assert.equal(r.method, "POST");
    assert.equal(r.headers.Authorization, "Bearer mock-fixture");
    assert.equal(r.headers["Content-Type"], "application/json");
    assert.match(r.headers["Idempotency-Key"], /^[0-9a-f-]{36}$/);
    assert.deepEqual(JSON.parse(r.body), {
      phone: phone.slice(1),
      otp: {
        template_type: registration ? 3 : 4,
        service_name: "Qaroqchi Pizza",
        code: "345678",
      },
    });
  }
  assert.notEqual(
    requests[1].headers["Idempotency-Key"],
    requests[2].headers["Idempotency-Key"],
  );
  await assert.rejects(
    dev.balance(async () => new Response("", { status: 401 })),
  );
  await assert.rejects(
    dev.sendOtp(phone, "456789", true, undefined, async () =>
      Response.json({ success: false }),
    ),
  );
});
test("Manual DevSMS dispatch is guarded and one budget reservation survives retries", async (t) => {
  const original = { ...process.env };
  t.after(() => {
    global.fetch = nativeFetch;
    for (const k of Object.keys(process.env))
      if (!(k in original)) delete process.env[k];
    Object.assign(process.env, original);
  });
  let calls = 0,
    body,
    key;
  global.fetch = async (url, opt) => {
    if (url.endsWith("/balance")) return Response.json({ balance: 214 });
    assert.equal(url, "https://devsms.uz/api/v1/sms");
    calls++;
    key = opt.headers["Idempotency-Key"];
    body = JSON.parse(opt.body);
    return Response.json({ success: true });
  };
  Object.assign(process.env, {
    NODE_ENV: "development",
    DEMO: "1",
    DEVSMS_API_TOKEN: "mock-fixture",
    SMS_LIVE_ENABLED: "1",
    SMS_PROVIDER: "devsms",
    SMS_BUDGET_UZS: "214",
    SMS_MAX_COST_UZS: "214",
    SMS_DAILY_LIMIT: "1",
  });
  const guest = (await req("menu")).cookie;
  const available = async () =>
    (await req("customer/me", undefined, guest)).data.manualSms.available;
  assert.equal(await available(), true);
  const mobile = "+998907771112";
  const ask = () =>
    req("customer/request-code", { phone: mobile, confirmSend: true }, guest);
  assert.equal(
    (await req("customer/request-code", { phone: mobile }, guest)).status,
    400,
  );
  const results = await Promise.all([ask(), ask()]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 429]);
  assert.equal(calls, 1);
  assert.equal(await available(), false);
  assert.deepEqual(results.find((r) => r.status === 200).data, { ok: true });
  assert.equal(body.otp.template_type, 3);
  assert.match(body.otp.code, /^\d{6}$/);
  assert.equal(
    (
      await app.db
        .prepare("SELECT amount FROM sms_reservations WHERE request_id=?")
        .get(key)
    ).amount,
    214,
  );
  const verify = (name) =>
    req("customer/verify", { phone: mobile, code: body.otp.code, name }, guest);
  assert.equal((await verify("")).status, 422);
  const signed = await verify("Mijoz");
  assert.equal(signed.status, 200);
  assert.equal((await verify("Mijoz")).status, 400);
  await assert.rejects(
    customer.requestCode(
      { ip: "local", body: { phone: "+998901100111" } },
      {},
      sms.send,
    ),
    { status: 429 },
  );
  assert.equal(calls, 1);
});
const order = (promo, total) => ({
  key: randomUUID(),
  name: "Test",
  phone,
  mode: "delivery",
  payment: "naqd",
  address: "Beruniy 12",
  items: [{ id: 1, sizeId: 1, qty: 1, price: 45000 }],
  promo,
  total,
});
test("Fixed promos, Tashkent scheduling, phone and quota limits, history, archive", async () => {
  const create = async (body) =>
    req(
      "admin/catalog",
      {
        action: "promo",
        code: "FIX",
        type: "fixed",
        minimum: 45000,
        value: 8000,
        max_uses: 2,
        per_customer_limit: 1,
        public_announcement: true,
        ...body,
      },
      admin,
    );
  assert.equal((await create({ starts_at: "2099-12-30T12:30" })).status, 200);
  const p = (await req("admin/catalog", undefined, admin)).data.promos[0];
  assert.equal(p.starts_at, "2099-12-30T07:30:00.000Z");
  assert.equal((await req("promo/FIX")).status, 404);
  assert.equal(
    (await create({ id: p.id, expires_at: "2001-01-01T00:00" })).status,
    200,
  );
  assert.equal((await req("promo/FIX")).status, 404);
  assert.equal((await create({ id: p.id })).status, 200);
  const guest = (await req("menu")).cookie;
  assert.equal((await req("orders", order("FIX", 37000), guest)).status, 201);
  assert.equal(
    (await req("orders", order("FIX", 37000), (await req("menu")).cookie))
      .status,
    400,
  );
  assert.equal(
    (
      await req(
        "orders",
        { ...order("FIX", 37000), phone: "+998900001213" },
        (await req("menu")).cookie,
      )
    ).status,
    201,
  );
  assert.equal((await req("promo/FIX")).status, 404);
  const history = await req("admin/redemptions/" + p.id, undefined, admin);
  assert.equal(history.data.length, 2);
  assert.equal(history.data[0].amount, 8000);
  assert.equal(
    (await req("admin/catalog", { action: "promo-archive", id: p.id }, admin))
      .status,
    200,
  );
  assert.equal((await req("menu")).data.products.length, 32);
  if (app.db.schema) {
    const constraints = await app.db.query(
      "SELECT convalidated FROM pg_constraint WHERE connamespace=$1::regnamespace AND contype='f'",
      [app.db.schema],
    );
    assert.ok(
      constraints.rows.length >= 12 &&
        constraints.rows.every((c) => c.convalidated),
    );
    return;
  }
  assert.equal(
    (await app.db.prepare("PRAGMA integrity_check").get()).integrity_check,
    "ok",
  );
  assert.deepEqual(await app.db.prepare("PRAGMA foreign_key_check").all(), []);
});
test("QR access and authenticated SVG", async () => {
  assert.equal((await req("admin/menu-qr.svg")).status, 401);
  const qr = await req("admin/menu-qr.svg", undefined, admin);
  assert.equal(qr.status, 200);
  assert.match(qr.data, /<title>http:\/\/localhost:3000\/<\/title>/);
  assert.match(qr.data, /<path d="M/);
});

test("A balance failure never reserves or sends, a timeout cannot trigger another send", async (t) => {
  const original = { ...process.env };
  t.after(() => {
    global.fetch = nativeFetch;
    for (const k of Object.keys(process.env))
      if (!(k in original)) delete process.env[k];
    Object.assign(process.env, original);
  });
  // This test file uses its own temporary SQLite database.
  await app.db.prepare("DELETE FROM sms_reservations").run();
  Object.assign(process.env, {
    NODE_ENV: "development",
    DEVSMS_API_TOKEN: "mock-fixture",
    SMS_LIVE_ENABLED: "1",
    SMS_PROVIDER: "devsms",
    SMS_MAX_COST_UZS: "214",
    SMS_DAILY_LIMIT: "1",
    SMS_BUDGET_UZS: "214",
  });
  let balance = null,
    posts = 0;
  global.fetch = async (url, opt) => {
    if (opt.method === "GET")
      return balance !== null
        ? Response.json({ balance })
        : new Response("", { status: 401 });
    posts++;
    throw Error("timeout");
  };
  const ask = () =>
    customer.requestCode(
      { ip: "fixture", body: { phone: "+998900001274" } },
      {},
      sms.send,
    );
  await assert.rejects(ask(), { status: 503 });
  for (balance of [0, "213.99", "unknown"]) {
    await assert.rejects(ask(), { status: 503 });
    assert.equal(posts, 0);
  }
  assert.equal(
    (await app.db.prepare("SELECT count(*) n FROM sms_reservations").get()).n,
    0,
  );
  balance = "214.00";
  await assert.rejects(ask(), { status: 503 });
  await assert.rejects(ask(), { status: 429 });
  assert.equal(posts, 1);
  assert.equal(
    (
      await app.db
        .prepare("SELECT used FROM customer_otps WHERE phone=?")
        .get("+998900001274")
    ).used,
    1,
  );
});

test("Account data persists across sessions and is isolated from guest access", async () => {
  const mobile = "+998909900011",
    guest = (await req("menu")).cookie;
  async function signin(name) {
    const response = {
      cookie(k, v, opts) {
        assert.ok(opts.httpOnly);
        this.value = k + "=" + v;
      },
    };
    const request = { ip: "local", headers: {}, body: { phone: mobile, name } };
    const result = await customer.requestCode(request, response, sms.send);
    request.body.code = result.devCode;
    const account = (await customer.verify(request, response)).customer;
    return { cookie: guest + "; " + response.value, account };
  }
  const one = await signin("Sinov");
  const body = { action: "address", address: "Beruniy ko‘chasi 12" };
  const profile = (data, who = one.cookie) =>
    req("customer/profile", data, who);
  assert.equal((await profile(body)).status, 400);
  assert.equal((await profile({ ...body, consent: true })).status, 200);
  assert.equal(
    (await profile({ action: "favorite", id: 1, enabled: true })).status,
    200,
  );
  const created = await req(
    "orders",
    { ...order(undefined, 45000), phone: mobile },
    one.cookie,
  );
  assert.equal(created.status, 201);
  await app.db
    .prepare("UPDATE customer_otps SET created_at=? WHERE phone=?")
    .run(new Date(Date.now() - 61000).toISOString(), mobile);
  const two = await signin("");
  const account = (await req("customer/me", undefined, two.cookie)).data
    .customer;
  assert.equal(account.name, "Sinov");
  assert.deepEqual(account.favorites, [1]);
  assert.equal(account.addresses.length, 1);
  const secondDevice =
    (await req("menu")).cookie + "; " + two.cookie.split("; ")[1];
  assert.equal((await req("orders", undefined, secondDevice)).data.length, 1);
  assert.equal((await req("orders", undefined, guest)).data.length, 0);
  assert.equal(
    (await req("orders/" + created.data.id + "/cancel", {}, guest)).status,
    404,
  );
  assert.equal(
    (
      await profile(
        { action: "remove-address", id: account.addresses[0].id },
        guest,
      )
    ).status,
    401,
  );
  assert.equal(
    (await req("admin/customers/" + account.id + "/revoke", {}, admin)).status,
    200,
  );
  for (const session of [one, two])
    assert.equal(
      (await req("customer/me", undefined, session.cookie)).data.customer,
      null,
    );
});

test("Cooldown and expiry boundaries invalidate earlier codes", async (t) => {
  const mobile = "+998909905555";
  const request = { ip: "clock", body: { phone: mobile }, headers: {} };
  const ask = () => customer.requestCode(request, {}, sms.send);
  const now = Date.now();
  t.mock.timers.enable({ apis: ["Date"], now });
  await ask();
  t.mock.timers.tick(59999);
  await assert.rejects(ask(), { status: 429 });
  t.mock.timers.tick(1);
  const second = await ask();
  const rows = await app.db
    .prepare("SELECT used,expires FROM customer_otps WHERE phone=? ORDER BY id")
    .all(mobile);
  assert.deepEqual(
    rows.map((r) => r.used),
    [1, 0],
  );
  assert.equal(rows[1].expires, now + 240000);
  request.body.code = second.devCode;
  request.body.name = "Test";
  t.mock.timers.tick(180000);
  await assert.rejects(customer.verify(request, {}), { status: 400 });
});

test("Returning DevSMS login, rolling daily limit and cumulative cap are independent", async (t) => {
  const original = { ...process.env };
  t.after(() => {
    for (const k of Object.keys(process.env))
      if (!(k in original)) delete process.env[k];
    Object.assign(process.env, original);
  });
  const mobile = "+998909906666";
  const request = {
    ip: "limits",
    headers: {},
    body: { phone: mobile, name: "Test" },
  };
  const ask = () => customer.requestCode(request, {}, sms.send);
  request.body.code = (await ask()).devCode;
  const account = (await customer.verify(request, { cookie() {} })).customer;
  await app.db
    .prepare("UPDATE customer_otps SET created_at=? WHERE phone=?")
    .run(new Date(Date.now() - 61000).toISOString(), mobile);
  await app.db.prepare("DELETE FROM sms_reservations").run();
  const sent = [];
  t.mock.method(global, "fetch", async (url, opts) => {
    if (url.endsWith("/balance"))
      return Response.json({ success: true, data: { balance: "214.00" } });
    sent.push(JSON.parse(opts.body).otp);
    return Response.json({ success: true });
  });
  Object.assign(process.env, {
    NODE_ENV: "development",
    DEVSMS_API_TOKEN: "fixture",
    SMS_LIVE_ENABLED: "1",
    SMS_PROVIDER: "devsms",
    SMS_MAX_COST_UZS: "107",
    SMS_DAILY_LIMIT: "1",
    SMS_BUDGET_UZS: "214",
  });
  assert.deepEqual(await ask(), { ok: true });
  assert.equal(sent[0].template_type, 4);
  request.body = { phone: mobile, code: sent[0].code };
  assert.equal(
    (await customer.verify(request, { cookie() {} })).customer.id,
    account.id,
  );
  request.body.phone = "+998909906667";
  await assert.rejects(ask(), { status: 429 });
  const ageReservations = async () =>
    await app.db
      .prepare("UPDATE sms_reservations SET created_at=?")
      .run(Date.now() - 86401000);
  await ageReservations();
  await ask();
  await ageReservations();
  request.body.phone = "+998909906668";
  await assert.rejects(ask(), { status: 429 });
  assert.equal(sent.length, 2);
  assert.equal(
    (
      await app.db
        .prepare("SELECT sum(amount) total FROM sms_reservations")
        .get()
    ).total,
    214,
  );
  process.env.SMS_BUDGET_UZS = "215";
  assert.throws(() => sms.liveConfig("devsms"), { status: 503 });
});
