const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const start = require("./fixture");
const fs = require("node:fs");
const take = (page, name) =>
  page.screenshot({ path: "qa/v26/" + name + ".png", animations: "disabled" });
const click = async (page, a) => {
  if (a.startsWith("tab:") && (await page.locator("aside").isHidden()))
    await page.click("header [data-act=sidebar]");
  return page
    .locator('[data-act="' + a + '"]:visible')
    .first()
    .click();
};
const wait = (p, selector) =>
  p.locator(selector).first().waitFor({ timeout: 7500 });
async function run() {
  const { credentials, url, close } = await start();
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.QP_BROWSER || "chrome",
    });
    const customer = await browser.newContext(),
      admin = await browser.newContext();
    const errors = [],
      rings = [];
    for (const context of [customer, admin]) {
      await context.route(/^https:/, (route) => route.abort());
      context.setDefaultTimeout(6500);
      context.on("page", (page) =>
        page.on("pageerror", (e) => {
          console.error(e);
          errors.push(e.message);
        }),
      );
      await context.exposeBinding("started", ({ page }, t, hz) => {
        if (hz === 980) rings.push({ time: t, tab: page.url() });
      });
      await context.addInitScript(() => {
        const buffer = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          const result = buffer.apply(this, args);
          if (this.context.state === "running") window.started(Date.now(), 980);
          return result;
        };
        const start = OscillatorNode.prototype.start;
        OscillatorNode.prototype.start = function (...args) {
          const result = start.apply(this, args);
          if (this.context.state === "running")
            window.started(Date.now(), this.frequency.value);
          return result;
        };
      });
    }
    await customer.addInitScript(
      () =>
        location.protocol.startsWith("http") &&
        sessionStorage.setItem("qp-welcome", "1"),
    );
    const shop = await customer.newPage(),
      a = await admin.newPage();
    await shop.goto(url);
    await shop.click('[data-act="browse"]');
    await wait(shop, ".card");
    await a.goto(url + "/admin");
    await wait(a, "#auth");
    await a.fill("[name=username]", credentials.username);
    await a.fill("[name=password]", credentials.password);
    await a.click("#auth button[type=submit]");
    await wait(a, ".metrics");
    const b = await admin.newPage();
    await b.goto(url + "/admin");
    await wait(b, ".metrics");
    for (const page of [a, b]) {
      await click(page, "enable");
      await page.locator("[data-act=enable]").waitFor({ state: "hidden" });
    }
    await click(a, "sound");
    await click(a, "test");
    await a.waitForTimeout(1100);
    assert.equal(rings.length, 1);
    rings.length = 0;
    await click(a, "close");
    const widths = [320, 360, 375, 390, 414, 430, 768, 1024, 1366, 1440, 1920];
    for (const width of widths) {
      for (const page of [shop, a]) {
        await page.setViewportSize({ width, height: width <= 430 ? 844 : 960 });
        await page.evaluate(() => document.fonts.ready);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        assert.equal(overflow, 0, page.url() + " " + width);
        if (page === shop) await take(page, "customer-" + width);
      }
    }
    console.log("Homepage + dashboard widths", widths);
    const category = shop.locator("#cats .category-card").first();
    await category.hover();
    await shop.waitForFunction(
      () =>
        getComputedStyle(document.querySelector("#cats .category-card"))
          .color === "rgb(255, 255, 255)",
    );
    await category.click();
    await shop.mouse.move(10, 10);
    assert.ok(await shop.locator("#cats .category-card.primary").count());
    await shop.setViewportSize({ width: 390, height: 844 });
    await shop.fill("#search", "lavash");
    assert.equal(await shop.locator(".card").count(), 5);
    await shop.fill("#search", "");
    for (const [i, n] of [12, 3, 2, 3, 5, 3, 4].entries()) {
      await click(shop, "cat:" + (i + 1));
      assert.equal(await shop.locator(".card").count(), n);
    }
    await click(shop, "cat:0");
    await click(shop, "fav:1");
    await click(shop, "favorites");
    assert.equal(await shop.locator(".card").count(), 1);
    await click(shop, "favorites");
    await click(shop, "size:1:2");
    await click(shop, "product:1");
    assert.match(await shop.innerText("dialog .confirm"), /80/);
    await take(shop, "product-mobile");
    await shop.locator('dialog [data-act="size:1:3"]').click();
    await click(shop, "confirm");
    await click(shop, "size:1:1");
    await click(shop, "add:1");
    await shop.reload();
    await wait(shop, ".card");
    await click(shop, "cart");
    assert.equal(await shop.locator(".line").count(), 2);
    await shop.selectOption('[data-item="0"]', "2");
    await click(shop, "qty:0:1");
    await shop.click("#checkout .sticky button");
    await click(shop, "map-location");
    await shop.fill("[name=address]", "Sinov ko‘chasi, 19");
    await shop.click('[data-act="confirm-location"]');

    await shop.fill("[name=name]", "Sinov");
    await shop.fill("[name=phone]", "+998 12");

    assert.equal(await shop.inputValue("[name=name]"), "Sinov");
    await shop.click("#checkout .sticky button");
    await wait(shop, "#notice");
    assert.equal(await a.locator(".ordergrid article").count(), 0);
    await shop.fill("[name=phone]", "+998 90 000 00 00");

    await shop.fill("[name=comment]", "Sinov buyurtmasi");
    await shop.evaluate(
      () => (document.querySelector("#notice").hidden = true),
    );
    await take(shop, "cart-mobile");
    await shop.click("#checkout .sticky button");
    await wait(shop, ".step-3");
    const sent = Date.now();
    await shop.click("#checkout .sticky button");
    await wait(a, '[data-act^="advance"]');
    await wait(shop, ".ticket");
    assert.equal(await shop.locator(".journey li").count(), 4);
    assert.match(shop.url(), /#track\/1/);
    await wait(shop, ".details-sheet .total");
    await take(shop, "details-mobile");
    await a.waitForTimeout(1000);
    assert.equal(rings.length, 1);
    assert.ok(rings[0].time - sent < 3000);
    console.log("Immediate sound after click (ms)", rings[0].time - sent);
    await b.reload();
    await wait(b, ".metrics");
    await click(b, "enable");
    await a.waitForTimeout(3300);
    assert.ok(rings.length >= 2);
    await click(a, "advance:1:accepted");
    await wait(shop, ".ticket .accepted");
    await a.waitForTimeout(500);
    const acceptedRings = rings.length;
    await a.waitForTimeout(3500);
    assert.equal(rings.length, acceptedRings);
    console.log("Accepted, no new sound after 3.5s");
    for (const status of ["preparing", "ready", "delivering", "done"]) {
      await click(a, "advance:1:" + status);
      await wait(shop, ".ticket ." + status);
      if (status === "ready")
        assert.equal(await shop.locator(".journey .complete").count(), 1);
      if (status === "done")
        assert.equal(await shop.locator(".journey .complete").count(), 4);
    }
    await a.waitForFunction(
      () =>
        document
          .querySelector(".metrics strong")
          .innerText.replace(/\D/g, "") === "205000",
      null,
      { timeout: 5000 },
    );
    assert.equal(
      (await a.locator(".metrics strong").first().innerText()).replace(
        /\D/g,
        "",
      ),
      "205000",
    );
    await take(shop, "tracking-mobile");
    await click(shop, "close");
    await click(shop, "add:1");
    await click(shop, "cart");
    await shop.click("#checkout .sticky button");
    await click(shop, "mode:pickup");
    await shop.click("#checkout .sticky button");
    await shop.click("#checkout .sticky button");
    await wait(a, '[data-act="advance:2:accepted"]');
    await wait(shop, ".ticket .new");
    assert.match(await shop.innerText(".journey"), /Olib ketishga tayyor/);
    for (const width of widths) {
      await a.setViewportSize({ width, height: width <= 430 ? 844 : 1000 });
      assert.equal(
        await a.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
        0,
        "Dashboard overflow " + width,
      );
      await a.evaluate(() => window.scrollTo(0, 0));
      await take(a, "admin-" + width);
    }
    await a.setViewportSize({ width: 390, height: 844 });
    await click(a, "tab:orders");
    await take(a, "orders-mobile");
    for (const status of ["accepted", "preparing", "ready", "done"]) {
      if (status === "preparing") await click(a, "lane:1");
      await click(a, "advance:2:" + status);
    }
    await shop
      .locator(".journey li")
      .filter({ hasText: "Olib ketildi" })
      .first()
      .waitFor();
    await click(shop, "close");
    await a.setViewportSize({ width: 1366, height: 940 });
    await click(a, "tab:home");
    await a.waitForFunction(
      () =>
        document
          .querySelector(".metrics strong")
          .innerText.replace(/\D/g, "") === "285000",
    );
    await take(a, "dashboard-desktop");
    // Keep one new order pending while another is rejected. Then cancel from the guest session.
    const submitOrder = async (ctx = customer) => {
      await ctx.request.get(url + "/api/menu");
      const response = await ctx.request.post(url + "/api/orders", {
        data: {
          name: "Test",
          phone: "+998900000000",
          key: crypto.randomUUID(),
          mode: "pickup",
          payment: "naqd",
          items: [{ id: 1, sizeId: 1, qty: 1, price: 45000 }],
          total: 45000,
        },
      });
      assert.equal(response.status(), 201);
      return (await response.json()).id;
    };
    await a.waitForTimeout(1100);
    const initial = rings.length;
    const one = await submitOrder();
    await a.waitForTimeout(1200);
    const secondGuest = await browser.newContext();
    const two = await submitOrder(secondGuest);
    await a.waitForTimeout(1300);
    assert.ok(rings.length >= initial + 2);
    await click(a, "reject:" + one);
    await a.fill("[name=reason]", "Sinov");
    await a.click("#reject [type=submit]");
    await wait(a, ".ordergrid .cancelled");
    await a.waitForTimeout(3500);
    const n = rings.length;
    assert.ok(n > initial + 2);
    assert.ok(
      (
        await secondGuest.request.post(url + "/api/orders/" + two + "/cancel", {
          data: {},
        })
      ).ok(),
    );
    await a.locator("#pending [data-act=pending]").waitFor({ state: "hidden" });
    await a.waitForTimeout(3400);
    assert.equal(rings.length, n);
    console.log(
      "Repeated alarm until all unseen orders are acknowledged or cancelled",
    );
    await secondGuest.close();
    await click(a, "tab:menu");
    await click(a, "edit:1");
    await a.fill("[name=name]", "Sinov Mix");
    await a.locator("[name=price]").first().fill("47000");
    await a.click("#product [type=submit]");
    await wait(shop, '.card:has-text("Sinov Mix")');
    await click(a, "stop:1");
    await a.click("#stop [type=submit]");
    await wait(shop, '.card:has-text("Tugagan")');
    await click(a, "tab:promo");
    await click(a, "code:0");
    await a.fill("[name=code]", "TEST");
    await a.fill("[name=value]", "10");
    await a.click("#promo [type=submit]");
    await wait(a, '[data-act="code:1"]');
    await click(a, "tab:settings");
    await a.selectOption("[name=pause]", "30");
    await a.click("#settings [type=submit]");
    await wait(shop, "#message .warn");
    await click(a, "logout");
    await wait(a, "#auth");
    await wait(b, "#auth");
    assert.ok(rings.every((x) => x.tab.endsWith("/admin")));
    assert.deepEqual(errors, []);
    console.log(
      "PASS · delivery, pickup, search, 7 categories, favorites, cart, validation, SSE, sales, audio, tabs, stop-list, edits, pause, logout",
    );
  } finally {
    await browser?.close();
    await close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
