"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
process.env.QP_TEST_PG = "0";
const start = require("./fixture");
async function main() {
  const app = await start();
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.QP_BROWSER || "chrome",
    });
    const ctx = await browser.newContext({
      timezoneId: "Pacific/Honolulu",
      reducedMotion: "reduce",
      viewport: { width: 390, height: 844 },
    });
    ctx.setDefaultTimeout(7000);
    await ctx.route(/^https:/, (r) => r.abort());
    const errors = [];
    ctx.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
    await ctx.addInitScript(
      () =>
        location.protocol.startsWith("http") &&
        sessionStorage.setItem("qp-welcome", "1"),
    );
    const shop = await ctx.newPage();
    await shop.goto(app.url);
    await shop.click('[data-act="browse"]');
    await shop.waitForSelector(".card");
    await shop.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await shop.reload();
    await shop.waitForSelector(".card");
    const cache = await shop.evaluate(async () => {
      const keys = await caches.keys();
      const assets = await (
        await caches.open(keys.find((k) => k.startsWith("qaroqchi-static-v30")))
      ).keys();
      return assets.map((x) => new URL(x.url).pathname);
    });
    assert.ok(
      cache.includes("/shop.js") && cache.includes("/assets/banner.webp"),
    );
    assert.ok(
      !cache.some((s) => s.startsWith("/api/") || s.startsWith("/admin")),
    );
    await ctx.setOffline(true);
    await shop.reload({ waitUntil: "domcontentloaded" });
    await shop.waitForSelector(".card");
    await shop.waitForSelector(".offline-banner");
    await ctx.setOffline(false);
    await shop.waitForFunction(() => freshMenu && identityReady);
    await shop.locator(".offer").scrollIntoViewIfNeeded();
    await shop.screenshot({ path: "qa/v26/offer.png" });
    await shop.click(".offer button");
    assert.equal(await shop.innerText("#cats .primary"), "Burger");
    await shop.click("#cats button");
    await shop.click('[data-act="add:1"]');
    await shop.click("#mobile .cart");
    await shop.focus("#checkout .sticky button");
    await shop.keyboard.press("Enter");
    await shop.waitForSelector(".step-2");
    await shop.click('[data-act="map-location"]');
    await shop.fill("[name=address]", "Sinov manzil, 23");
    await shop.click('[data-act="confirm-location"]');

    await shop.fill("[name=name]", "Sinov");
    await shop.fill("[name=phone]", "+998900000000");
    const a = await ctx.newPage();
    await ctx.request.post(app.url + "/api/admin/login", {
      data: app.credentials,
    });
    await a.goto(app.url + "/admin");
    await a.waitForSelector(".metrics");
    const tab = async (name) => {
      if (await a.locator("aside").isHidden())
        await a.click("header [data-act=sidebar]");
      await a.click(`aside [data-act="tab:${name}"]`);
      await a.waitForFunction(
        () =>
          !document
            .querySelector("#content")
            .textContent.includes("Yuklanmoqda"),
      );
    };
    await tab("settings");
    assert.equal(await a.inputValue("#alarm [name=volume]"), "100");
    for (const tone of ["pulse", "bell", "signal"]) {
      await a.selectOption("#alarm [name=tone]", tone);
      assert.equal(
        await a.evaluate(() => localStorage.getItem("qaroqchi-tone")),
        JSON.stringify(tone),
      );
    }
    await a.click("#alarm [data-act=test]");
    await a.waitForSelector("#alarm [data-act=mute]");
    await a.uncheck("[name=open]");
    await a.click("#settings [type=submit]");
    await shop.waitForSelector("#checkout .sticky button:disabled");
    await shop.waitForSelector("footer .availability-dot.closed", {
      state: "attached",
    });
    await shop.waitForSelector("#checkout .sticky .red");
    assert.equal(await shop.innerText(".route span"), "Sinov manzil, 23");
    await a.waitForSelector("#business-status .cancelled");
    await a.check("[name=open]");
    await a.click("#settings [type=submit]");
    await shop.waitForSelector("#checkout .sticky button:enabled");
    await shop.click("#checkout .sticky button");
    await shop.click("#checkout .sticky button");
    await shop.waitForSelector(".ticket .new");
    await shop.screenshot({ path: "qa/v26/active-order.png" });
    await tab("orders");
    await a.waitForSelector(".ordergrid article");
    for (const width of [320, 360, 375, 390, 414, 768, 1366]) {
      const height = width <= 414 ? 844 : 960;
      for (const page of [shop, a])
        await page.setViewportSize({ width, height });
      for (const name of [
        "home",
        "orders",
        "menu",
        "categories",
        "reviews",
        "reports",
        "customers",
        "promo",
        "settings",
      ]) {
        await tab(name);
        const bad = await a.evaluate(() =>
          [
            document.documentElement,
            ...document.querySelectorAll(
              ".box,.entry,aside button,.ordergrid article",
            ),
          ]
            .filter(
              (el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1,
            )
            .map((el) => el.className || el.nodeName),
        );
        assert.deepEqual(bad, [], name + " " + width + " " + bad);
        if (
          [320, 390, 1366].includes(width) &&
          ["home", "settings"].includes(name)
        ) {
          await a.evaluate(() => {
            document.querySelector("#notice").hidden = true;
          });
          await a.waitForTimeout(140);
          await a.screenshot({ path: `qa/v26/${name}-${width}.png` });
        }
      }
      assert.ok(
        await shop
          .locator("dialog")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
    }
    await tab("orders");
    await a.click('[data-act="reject:1"]');
    await a.fill("[name=reason]", "Sinov");
    await a.click("#reject [type=submit]");
    await shop.waitForSelector(".ticket .cancelled");
    assert.equal(await shop.locator(".journey").count(), 0);
    assert.match(await shop.innerText(".ticket"), /Sinov/);
    assert.deepEqual(errors, []);
    console.log(
      "PASS PWA assets, banner CTA, keyboard, pause/resume, manual checkout, admin sections at seven widths, cancellation",
    );
  } finally {
    await browser?.close();
    await app.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
