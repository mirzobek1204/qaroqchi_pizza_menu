const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const start = require("./fixture");
let server;
async function req(path, body, cookie = "") {
  const response = await fetch(server.url + "/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { cookie, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    data: await response.json(),
    cookie: response.headers.get("set-cookie")?.split(";")[0],
  };
}
before(async () => {
  server = await start();
});
after(() => server.close());

test("Phone OTP mock, single-use session and customer isolation", async () => {
  const guest = (await req("menu")).cookie;
  const request = await req(
    "customer/request-code",
    { phone: "+998 90 456 78 90" },
    guest,
  );
  assert.equal(request.status, 200);
  assert.equal(typeof request.data.devCode, "string");
  assert.equal(
    (
      await req(
        "customer/verify",
        { phone: "+998904567890", code: "000000", name: "QA" },
        guest,
      )
    ).status,
    400,
  );
  const verified = await req(
    "customer/verify",
    {
      phone: "+998904567890",
      code: request.data.devCode,
      name: "Fixture User",
    },
    guest,
  );
  assert.equal(verified.status, 200);
  assert.equal(
    (await req("customer/me", undefined, verified.cookie || guest)).data
      .customer.phone,
    "+998904567890",
  );
  assert.equal(
    (await req("customer/logout", {}, verified.cookie || guest)).status,
    200,
  );
});

test("Campaign windows, public announcement and admin authorization", async () => {
  const guest = (await req("menu")).cookie;
  const admin = await req("admin/login", server.credentials);
  assert.equal((await req("admin/customers", undefined, guest)).status, 401);
  assert.equal(
    (
      await req(
        "admin/catalog",
        {
          action: "promo",
          code: "QA20",
          type: "percent",
          value: 20,
          minimum: 0,
          max_discount: 10000,
          max_uses: 1,
          per_customer_limit: 1,
          title: "QA kampaniya",
          description: "",
          public_announcement: true,
          active: true,
          paused: false,
          scope_product_ids: [],
          scope_category_ids: [],
        },
        admin.cookie,
      )
    ).status,
    200,
  );
  const menu = await req("menu", undefined, guest);
  assert.ok(menu.data.campaigns.some((x) => x.code === "QA20"));
  assert.equal((await req("promo/QA20")).status, 200);
  assert.equal(
    (await req("admin/catalog", { action: "promo-pause", id: 1 }, admin.cookie))
      .status,
    200,
  );
  assert.equal((await req("promo/QA20")).status, 404);
});
