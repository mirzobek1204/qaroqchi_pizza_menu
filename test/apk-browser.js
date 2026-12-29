"use strict";
// Serve the actual APK bundle in desktop Chrome with an isolated API.
// This tests resources and web behavior only. It does not emulate Android.
process.env.QP_STRICT_TEST = "1";
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { unzipSync } = require("fflate");
const old = process.env.QP_V30_ROOT;
const start = old
  ? require(require("node:path").resolve(old, "test/fixture.js"))
  : require("./fixture");
async function run(file) {
  const files = unzipSync(fs.readFileSync(file));
  const assets = Object.keys(files).filter(
    (x) => x.startsWith("assets/shop/") && !x.endsWith("/"),
  );
  const prefix = "assets/shop";
  for (const key of assets) {
    let expected = fs.readFileSync("public" + key.slice(prefix.length));
    if (key === prefix + "/index.html")
      expected = Buffer.from(
        expected
          .toString()
          .replace(/^.*(?:src="\/pwa.js"|rel="manifest").*$/gm, ""),
      );
    assert.ok(expected.equals(files[key]), key);
  }
  const app = await start();
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.QP_BROWSER || "chrome",
    });
    const page = await browser.newPage({
      viewport: { width: 360, height: 800 },
      serviceWorkers: "block",
      userAgent: "QaroqchiPizza/2.0.3 (com.qaroqchipizza.app)",
    });
    page.setDefaultTimeout(9000);
    const errors = [],
      seen = new Set();
    let offline = true;
    page.on("pageerror", (e) => errors.push(e.name));
    await page.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (u.origin !== app.url) return route.abort();
      if (u.pathname.startsWith("/api/"))
        return offline ? route.abort() : route.continue();
      const path = u.pathname === "/" ? "/index.html" : u.pathname;
      const file = files[prefix + path];
      if (!file) {
        errors.push(path);
        return route.abort();
      }
      seen.add(path);
      const types = {
        js: "text/javascript",
        css: "text/css",
        html: "text/html",
        svg: "image/svg+xml",
        webp: "image/webp",
        woff2: "font/woff2",
        png: "image/png",
      };
      return route.fulfill({
        body: Buffer.from(file),
        contentType: types[path.split(".").pop()],
      });
    });
    await page.goto(app.url);
    await page.waitForSelector("#results [data-act=retry]");
    assert.equal(await page.locator(".card").count(), 0);
    offline = false;
    await page.click("#results [data-act=retry]");
    await page.waitForSelector("#welcome");
    assert.equal(await page.locator("[data-act=browse]").count(), 0);
    await page.click("#welcome .sun");
    await page.waitForSelector("#welcome-error:not(:empty)");
    assert.equal(await page.locator(".card").count(), 0);
    await page.fill("#welcome [name=given]", "Sinov");
    await page.fill("#welcome [name=family]", "Android");
    await page.fill("#welcome [name=phone]", "900000010");
    await page.click("#welcome .sun");
    await page.click('[data-act="add:1"]');
    await page.reload();
    await page.click("#mobile .cart");
    await page.waitForSelector(".line");
    await page.click("#checkout .sticky button");
    assert.equal(await page.evaluate(() => window.qpBack()), true);
    await page.waitForSelector(".step-1");
    await page.click("#checkout .sticky button");
    if (old) {
      await page.click('[data-act="map-location"]');
      await page.fill('[name="address"]', "Beruniy Sinov 12");
      await page.click('[data-act="confirm-location"]');
    } else await page.click('[data-act="mode:pickup"]');
    await page.click("#checkout .sticky button");
    await page.click("#checkout .sticky button");
    await page.waitForSelector(".ticket");
    const list = await page.request.get(app.url + "/api/orders");
    const result = await list.json();
    assert.equal(result.length, 1);
    assert.equal(result[0].mode, old ? "delivery" : "pickup");
    if (old) assert.equal(result[0].address, "Beruniy Sinov 12");
    await page.screenshot({
      animations: "disabled",
      path: old ? "qa/v31/apk-v30-360.png" : "qa/v31/apk-chrome-360.png",
    });
    if (old) {
      // A strict server must ignore contacts saved by the transition client.
      await page.route("**/api/customer/me", (route) =>
        route.fulfill({
          json: {
            customer: null,
            registrationRequired: true,
            canImportOrders: true,
          },
        }),
      );
      await page.reload();
      await page.waitForSelector("#welcome [name=previous]");
      assert.equal(await page.locator(".card").count(), 0);
      assert.equal(await page.locator("[data-act=browse]").count(), 0);
    }
    for (const path of [
      "/index.html",
      "/shop.js",
      "/maps.js",
      "/address.js",
      "/checkout.css",
      "/common.js",
    ])
      assert.ok(seen.has(path), path);
    assert.deepEqual(errors, []);
    console.log(
      "PASS APK assets",
      old ? "3.0" : "3.1",
      assets.length,
      "Chromium offline retry, contact gate, cart persistence, back",
      old ? "manual delivery" : "pickup",
    );
  } finally {
    await browser?.close();
    await app.close();
  }
}
run(process.argv[2]).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
