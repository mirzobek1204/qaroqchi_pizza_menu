"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const start = require("./fixture");
async function verify() {
  const app = await start();
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.QP_BROWSER || "chrome",
    });
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    context.setDefaultTimeout(9000);
    const p = await context.newPage(),
      errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const shot = async (name) => {
      await p.waitForTimeout(330);
      await p.screenshot({
        path: "qa/v28/" + name + ".png",
        animations: "disabled",
      });
    };
    const act = (a) =>
      p
        .locator('[data-act="' + a + '"]:visible')
        .first()
        .click();
    const pay = () => p.click("#checkout .sticky button");
    const fits = async () =>
      assert.ok(
        await p.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll("dialog[open]")].every(
              (d) => d.scrollWidth <= d.clientWidth + 1,
            ),
        ),
      );
    const widths = [320, 360, 375, 390, 412, 430, 768, 1366];
    const sizes = async () => {
      for (const width of widths) {
        await p.setViewportSize({ width, height: width === 320 ? 568 : 844 });
        await fits();
      }
      await p.setViewportSize({ width: 390, height: 844 });
    };
    const live = process.env.QP_LIVE_TILES === "1";
    if (!live) await context.route(/^https:/, (route) => route.abort());
    await context.route(app.url + "/api/map-config", (r) =>
      r.fulfill({ json: { search: false } }),
    );
    await p.addInitScript(() => {
      window.clears = [];
      Object.defineProperty(navigator, "geolocation", {
        value: {
          watchPosition(cb, fail, opts) {
            window.gps = cb;
            window.deny = fail;
            window.options = opts;
            return 41;
          },
          clearWatch(id) {
            window.clears.push(id);
          },
        },
      });
    });
    await p.goto(app.url);
    await p.waitForSelector("#welcome");
    await sizes();
    await shot("onboarding");
    await p.fill("[name=given]", "Aziza");
    await p.fill("[name=family]", "Sinov");
    await p.fill("#welcome [name=phone]", "123");
    await p.click("#welcome .sun");
    await p.waitForSelector("#welcome-error:not(:empty)");
    await p.fill("#welcome [name=phone]", "+998 (90) 000-00-01");
    assert.equal(await p.inputValue("[name=phone]"), "+998 90 000 00 01");
    await p.fill("[name=phone]", "900000001");
    assert.equal(
      await p.evaluate(() => localStorage.getItem("qaroqchi-guest-contact")),
      null,
    );
    await p.check("[name=remember]");
    await p.click("#welcome .sun");
    await p.reload();
    await p.waitForSelector(".card");
    assert.equal(await p.locator("#welcome").count(), 0);
    assert.equal(await p.evaluate(() => !!window.L), false);
    assert.equal(
      (await (await context.request.get(app.url + "/api/customer/me")).json())
        .customer,
      null,
    );
    await shot("homepage");
    await act("add:1");
    await act("cart");
    await pay();
    assert.equal(await p.inputValue("[name=name]"), "Aziza Sinov");
    await act("step-back");
    await p.locator(".sides button").first().click();
    assert.equal(await p.locator(".line").count(), 2);
    await act("qty:0:1");
    await act("qty:0:-1");
    await sizes();
    await p.evaluate(() => {
      document.querySelector("#notice").hidden = true;
      document.querySelector("dialog").scrollTop = 0;
    });
    await shot("cart");
    await pay();
    await p.evaluate(() =>
      document
        .querySelector("#checkout")
        .addEventListener(
          "submit",
          () => (window.mapBegin = performance.now()),
          { once: true },
        ),
    );
    await pay();
    await p.waitForSelector(".leaflet-container");
    assert.equal(await p.innerText("#pin-readout"), "");
    const t = await p.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter((e) => e.name.includes("leaflet"))
        .map((e) => [e.name.split("/").pop(), e.duration]),
    );
    console.log("Map assets", t);
    if (live) {
      await p.waitForSelector(".leaflet-tile-loaded");
      console.log(
        "First visible tile after submit (ms)",
        await p.evaluate(() => Math.round(performance.now() - window.mapBegin)),
      );
    }
    assert.equal(
      await p.evaluate(() => pastedPoint("https://example.com/maps/@41,60")),
      undefined,
    );
    assert.equal(await p.evaluate(() => pastedPoint("91, 60")), undefined);
    assert.deepEqual(
      await p.evaluate(() =>
        pastedPoint("https://maps.google.com/?q=41.70%2C60.73"),
      ),
      [60.73, 41.7],
    );
    await act("confirm-location");
    await p.waitForSelector("#location-map");
    await act("gps-location");
    await p.evaluate(() => window.deny({ code: 1 }));
    assert.match(await p.innerText("#notice"), /ruxsat/);
    await act("gps-location");
    await p.evaluate(() => {
      window.gps({
        coords: { latitude: 41.6911, longitude: 60.74, accuracy: 155 },
      });
      window.gps({
        coords: { latitude: 41.6913, longitude: 60.7401, accuracy: 23 },
      });
      window.gps({
        coords: { latitude: 41.6914, longitude: 60.7402, accuracy: 99 },
      });
    });
    assert.equal(
      await p.evaluate(() => window.options.enableHighAccuracy),
      true,
    );
    assert.match(await p.innerText("#pin-readout"), /23 m/);
    await p.locator("#location-map").click({ position: { x: 125, y: 124 } });
    const pin = await p.innerText("#pin-readout");
    await p.evaluate(() =>
      gps({ coords: { latitude: 41.6935, longitude: 60.742, accuracy: 2 } }),
    );
    assert.equal(await p.innerText("#pin-readout"), pin);
    assert.ok(await p.evaluate(() => clears.length >= 2));
    await p.fill(
      "#place-search",
      "https://www.google.com/maps/place/Home/@41.6,60.71,15z/data=!3d41.691234567!4d60.740123456",
    );
    assert.match(
      await p.getAttribute("#open-point", "href"),
      /41.691234567,60.740123456/,
    );
    await p.evaluate(() => {
      document.querySelector("#notice").hidden = true;
      document.querySelector("dialog").scrollTop = 0;
    });
    if (live) await p.waitForSelector(".leaflet-tile-loaded");
    await shot("map");
    await fits();
    await p.click(".landmark summary");
    await p.fill("[name=landmark]", "Bog‘ yonida");
    await p.fill("[name=apartment]", "12");
    await p.check("[name=save_address]");
    const staff = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    await staff.route(app.url + "/api/map-config", (r) =>
      r.fulfill({ json: { search: false } }),
    );
    if (!live) await staff.route(/^https:/, (route) => route.abort());
    assert.equal(
      (
        await staff.request.post(app.url + "/api/admin/login", {
          data: app.credentials,
        })
      ).status(),
      200,
    );
    const a = await staff.newPage();
    a.setDefaultTimeout(9000);
    await a.goto(app.url + "/admin");
    await a.click('aside [data-act="tab:orders"]');
    await p.bringToFront();
    await shot("checkout");
    const posted = p.waitForRequest(
      (r) => r.method() === "POST" && r.url() === app.url + "/api/orders",
    );
    await act("confirm-location");
    await p.waitForSelector(".step-3");
    await pay();
    const order = (await posted).postDataJSON();
    assert.equal(order.lat, 41.691234567);
    assert.equal(order.lng, 60.740123456);
    await p.waitForSelector(".ticket .new");
    await shot("success");
    await a.click('[data-act="order-detail:1"]');
    await a.waitForSelector(".order-detail");
    assert.match(await a.innerText(".order-detail"), /41.691234567/);
    assert.equal(await a.locator(".order-detail a[href^='tel:']").count(), 1);
    if (live) await a.waitForSelector("#delivery-map .leaflet-tile-loaded");
    await a.waitForTimeout(450);
    await a.screenshot({ path: "qa/v28/admin.png" });
    assert.equal(
      (
        await (
          await staff.request.post(app.url + "/api/orders/receipt", {
            data: { key: order.key },
          })
        ).json()
      ).id,
      null,
    );
    await p.reload();
    await p.waitForSelector(".details-sheet .ticket");
    await act("close");
    await act("add:1");
    await act("cart");
    await pay();
    assert.match(await p.innerText(".route"), /41.691235/);
    await act("map-location");
    await act("gps-location");
    const stopped = await p.evaluate(() => clears.length);
    await p.evaluate(() => qpBack());
    assert.ok((await p.evaluate(() => clears.length)) > stopped);
    assert.equal(await p.locator("#checkout").count(), 1);
    await p.evaluate(() => qpBack());
    await p.evaluate(() => qpBack());
    await p.waitForSelector("dialog", { state: "hidden" });
    await p.reload();
    await act("cart");
    await pay();
    await act("map-location");
    await p.fill("#place-search", "41.6915,60.7426");
    await p.click(".landmark summary");
    await p.check("[name=save_address]");
    await p.selectOption("[name=label]", "Ish");
    await act("confirm-location");
    assert.equal(await p.locator(".saved-list .row").count(), 2);
    await p.locator(".saved-list .grow").last().click();
    assert.match(await p.innerText(".route"), /41.691235/);
    await act("mode:pickup");
    await p.click(".recipient summary");
    await p.fill("[name=name]", "Boshqa Sinov");
    await p.fill("[name=phone]", "910000002");
    await context.setOffline(true);
    await pay();
    assert.equal(await p.locator(".recipient").count(), 1);
    await context.setOffline(false);
    await pay();
    await pay();
    await p.waitForSelector(".ticket .new");
    await act("close");
    await act("add:1");
    await act("cart");
    await pay();
    assert.equal(await p.inputValue("[name=name]"), "Aziza Sinov");
    await act("step-back");
    await act("close");
    await act("profile");
    await act("contact");
    await p.fill("[name=family]", "Yangi");
    await p.check("[name=remember]");
    await p.click("#welcome .sun");
    await p.reload();
    await act("cart");
    await pay();
    assert.equal(await p.inputValue("[name=name]"), "Aziza Yangi");
    await act("step-back");
    await act("close");
    await act("profile");
    await act("contact");
    await act("erase-local");
    await p.click(".qp-ask .primary");
    await p.reload();
    await act("cart");
    await pay();
    assert.equal(await p.inputValue("[name=name]"), "");
    assert.equal(await p.locator(".saved-list").count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      "PASS V2.8 consent, widths, Leaflet, GPS refinement, precise link, admin, addresses, back, offline cart, one-off recipient, edit and erase",
    );
  } finally {
    await browser?.close();
    await app.close();
  }
}
verify().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
