const assert = require("node:assert/strict");
const { chromium } = require("playwright");
process.env.QP_TEST_PG = "0";
process.env.QP_MAP_FIXTURE = "1";
const start = require("./fixture");
(async () => {
  const app = await start(),
    url = app.url;
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.QP_BROWSER || "chrome",
    });
    const c = await browser.newContext({
      viewport: { width: 360, height: 800 },
      hasTouch: true,
      serviceWorkers: "block",
    });
    const p = await c.newPage(),
      errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(6500);
    await c.route("**/*", (r) =>
      r
        .request()
        .url()
        .startsWith(url + "/")
        ? r.continue()
        : r.abort(),
    );
    let connects = 0;
    await p.route(url + "/api/events", (r) =>
      ++connects === 1
        ? r.fulfill({
            status: 200,
            headers: { "Content-Type": "text/event-stream" },
            body: "retry: 300\ndata: sync\n\n",
          })
        : r.continue(),
    );
    await p.goto(url);
    await p.click('[data-act="browse"]');
    await p.waitForSelector(".card");
    await p.waitForTimeout(900);
    assert.equal(connects, 2);
    const click = (a) =>
      p
        .locator('[data-act="' + a + '"]:visible')
        .first()
        .click();
    await p.evaluate(() => {
      const hero = document.querySelector("#hero");
      for (const [event, x] of [
        ["touchstart", 260],
        ["touchend", 50],
      ])
        hero.dispatchEvent(
          new TouchEvent(event, {
            changedTouches: [
              new Touch({
                identifier: 1,
                target: hero,
                clientX: x,
                clientY: 150,
              }),
            ],
          }),
        );
    });
    assert.equal(await p.locator(".hero-layer").count(), 1);
    assert.equal(
      await p.locator(".hero-layer").getAttribute("src"),
      "/assets/banner.webp",
    );
    await click("add:1");
    await click("cart");
    await p.click("#checkout .sticky button");
    await click("map-location");
    await p.evaluate(() =>
      Object.defineProperty(navigator, "geolocation", {
        value: {
          getCurrentPosition(success) {
            success({
              coords: { latitude: 41.6908, longitude: 60.7401, accuracy: 150 },
            });
          },
        },
      }),
    );
    await click("gps-location");
    await p.waitForSelector('#notice:has-text("aniqligi past")');
    await p.waitForFunction(() =>
      document.querySelector("[name=address]").value.includes("12"),
    );
    await p.waitForSelector(".gps:visible");
    await click("confirm-location");

    await p.fill("[name=name]", "Sinov");
    await p.fill("[name=phone]", "+998901230012");
    const submit = () => p.click("#checkout .sticky button");
    await click("step-back");
    await p.route(url + "/api/promo/quote", (r) =>
      r.fulfill({
        json: {
          selected: {
            savings: 4500,
            promo: {
              code: "MOCK",
              productIds: [],
              categoryIds: [],
              type: "percent",
              min_subtotal: 0,
              value: 10,
              expires_at: new Date(Date.now() + 1300).toISOString(),
            },
          },
        },
      }),
    );

    await p.fill("[name=code]", "MOCK");
    await click("promo");
    await p.waitForSelector('#checkout:has-text("Chegirma")');
    await submit();
    await p.waitForTimeout(1400);
    await submit();
    await p.waitForSelector('#notice:has-text("muddati tugadi")');
    let calls = 0;
    await p.route(url + "/api/orders", async (route) => {
      if (route.request().method() === "GET") return route.continue();
      calls++;
      if (calls === 1)
        return route.fulfill({
          status: 503,
          json: { error: "Serverda xato yuz berdi" },
        });
      if (calls === 2) {
        await new Promise((r) => setTimeout(r, 650));
        const done = await route.fetch();
        assert.equal(done.status(), 201);
        return route.abort();
      }
      await new Promise((r) => setTimeout(r, 650));
      return route.continue();
    });
    await submit();
    await submit();
    await p.waitForSelector('#notice:has-text("Serverda")');
    assert.equal(await p.locator(".review-line").count(), 1);
    await submit();
    await p.waitForSelector("#checkout[inert]");
    await p.evaluate(() => document.querySelector("#checkout").requestSubmit());
    await p.waitForSelector(".ticket");
    assert.equal(calls, 2);
    assert.equal(
      (await app.db.prepare("SELECT count(*) n FROM orders").get()).n,
      1,
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS SSE reconnect, static hero after swipe, inaccurate GPS, reverse, promo expiry, server error, lost response after commit, slow retry, duplicate prevention",
    );
  } finally {
    await browser?.close();
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
