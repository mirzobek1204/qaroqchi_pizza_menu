"use strict";
const { chromium, request } = require("playwright");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const start = require("./fixture");

const order = (key = randomUUID()) => ({
  key,
  phone: "+998901112233",
  name: "Indicator test",
  mode: "delivery",
  payment: "naqd",
  address: "Beruniy test",
  items: [{ id: 1, sizeId: 1, price: 45000, qty: 1 }],
  total: 45000,
});

(async () => {
  const app = await start();
  const browser = await chromium.launch({
    ...(process.env.QP_BROWSER_PATH
      ? { executablePath: process.env.QP_BROWSER_PATH }
      : { channel: process.env.QP_BROWSER || "chrome" }),
  });
  const admin = await request.newContext();
  try {
    const ctx = await browser.newContext({ serviceWorkers: "block" });
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    await page.route(/^https:/, (route) => route.abort());
    await page.goto(app.url);
    await page.click('[data-act="browse"]');
    await page.waitForSelector(".card");
    const indicator = page.locator("#mobile .orders");
    assert.equal(await indicator.getAttribute("aria-label"), "Buyurtmalar");
    assert.equal(await indicator.locator(".order-badge").isHidden(), true);

    for (let i = 1; i <= 1; i++) {
      const response = await ctx.request.post(app.url + "/api/orders", {
        data: order(),
      });
      assert.equal(response.status(), 201);
      await page.waitForFunction(
        (count) =>
          document.querySelector("#mobile .order-badge")?.textContent ===
          String(count),
        i,
      );
      assert.equal(
        await indicator.getAttribute("aria-label"),
        `Buyurtmalar, ${i} ta faol`,
      );
      assert.equal(
        await indicator.evaluate((el) => el.classList.contains("has-active")),
        true,
      );
      assert.equal(
        await page.locator("#top .orders .order-badge").textContent(),
        String(i),
      );
    }

    const duplicate = await ctx.request.post(app.url + "/api/orders", {
      data: order(),
    });
    assert.equal(duplicate.status(), 409);
    assert.equal((await duplicate.json()).code, "ACTIVE_ORDER");
    await page.click('[data-act="add:1"]');
    await page.click('[data-act="cart"]');
    await page.waitForSelector(".active-checkout-notice");
    assert.ok(
      await page.getByText("Buyurtmani kuzatish", { exact: true }).isVisible(),
    );
    await page.click("#checkout .sticky button");
    await page.click('[data-act="mode:pickup"]');
    await page.fill("#checkout [name=phone]", "901112233");
    await page.fill("#checkout [name=name]", "Indicator test");
    await page.click("#checkout .sticky button");
    await page.waitForSelector(".step-3");
    assert.equal(
      await page.locator("#checkout .sticky button").isDisabled(),
      true,
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(
      await indicator
        .locator(":scope > svg")
        .evaluate((el) => getComputedStyle(el).animationName),
      "none",
    );

    await page.reload();
    await page.waitForFunction(
      () => document.querySelector("#mobile .order-badge")?.textContent === "1",
    );

    const login = await admin.post(app.url + "/api/admin/login", {
      data: app.credentials,
    });
    assert.equal(login.status(), 200);
    for (const status of [
      "accepted",
      "preparing",
      "ready",
      "delivering",
      "done",
    ])
      assert.equal(
        (
          await admin.post(app.url + "/api/admin/orders/1", {
            data: { status },
          })
        ).status(),
        200,
      );
    await page.waitForFunction(
      () => document.querySelector("#mobile .order-badge")?.hidden === true,
    );
    assert.equal(await indicator.getAttribute("aria-label"), "Buyurtmalar");
    assert.equal(await page.locator(".active-checkout-notice").count(), 0);
    assert.equal(
      await page.locator("#checkout .sticky button").isEnabled(),
      true,
    );
    assert.equal(
      await indicator.evaluate((el) => el.classList.contains("has-active")),
      false,
    );
    console.log(
      "PASS active-order indicator zero, one, duplicate rejection, checkout notice, refresh and status removal",
    );
  } finally {
    await admin.dispose();
    await browser.close();
    await app.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
