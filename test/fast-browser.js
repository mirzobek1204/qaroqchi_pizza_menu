const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const start = require("./fixture");
(async () => {
  const app = await start(),
    b = await chromium.launch({ channel: process.env.QP_BROWSER || "chrome" });
  try {
    const ctx = await b.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
      isMobile: true,
      hasTouch: true,
      permissions: ["geolocation"],
      geolocation: { latitude: 41.697, longitude: 60.747, accuracy: 8 },
    });
    const p = await ctx.newPage(),
      errors = [],
      submitted = [];
    p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("request", (req) => {
      if (req.method() === "POST" && req.url() === app.url + "/api/orders")
        submitted.push(req.postDataJSON());
    });
    await p.route("**/api/map-config", (r) =>
      r.fulfill({ json: { search: false } }),
    );
    await p.route("https://tile.openstreetmap.org/**", (r) =>
      r.fulfill({ path: "public/assets/logo.webp" }),
    );
    await p.goto(app.url);
    await p.waitForSelector("#welcome");
    const take = (name) => p.screenshot({ path: "qa/quick-" + name + ".png" });
    const click = (a) =>
      p
        .locator('[data-act="' + a + '"]:visible')
        .first()
        .click();
    await take("welcome");
    await p.fill("[name=given]", "Sinov");
    await p.fill("[name=family]", "Testov");
    await p.fill("[name=phone]", "900000000");
    await p.check("#welcome [name=remember]");
    await p.click("#welcome .sun");
    await click("add:1");
    await p.click("#mobile .cart");
    await p.click("#checkout .sticky button");
    assert.match(await p.innerText(".recipient"), /Sinov Testov/);
    await take("cart");
    await click("map-location");
    await p.waitForSelector(".leaflet-tile-loaded");
    await click("gps-location");
    await p.waitForSelector('#pin-readout:has-text("41.697")');
    await take("map");
    await p.fill("#place-search", "41.691023, 60.745908");
    await p.press("#place-search", "Enter");
    await p.waitForSelector('#pin-readout:has-text("41.691023")');
    await click("confirm-location");
    await p.click(".recipient summary");
    await p.fill("#checkout [name=phone]", "911111111");
    await p.fill("#checkout [name=name]", "Test oluvchi");
    await p.click("#checkout .sticky button");
    await p.click("#checkout .sticky button");
    await p.waitForSelector(".ticket");
    assert.equal(submitted.length, 1);
    assert.equal(submitted[0].name, "Test oluvchi");
    assert.equal(submitted[0].lat, 41.691023);
    assert.equal(submitted[0].lng, 60.745908);
    await p.evaluate(async () => {
      const list = await api("orders");
      await api("orders/" + list[0].id + "/cancel", {});
      await refresh("orders");
    });
    await click("close");
    let allow;
    const wait = new Promise((resolve) => {
      allow = resolve;
    });
    await p.route("**/api/menu", async (route) => {
      await wait;
      await route.continue();
    });
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.waitForSelector(".card");
    assert.equal(await p.locator("#welcome").count(), 0);
    await click("add:1");
    await p.click("#mobile .cart");
    await p.click("#checkout .sticky button");
    assert.match(await p.innerText(".recipient"), /Sinov Testov/);
    await click("mode:pickup");
    await p.click("#checkout .sticky button");
    await p
      .getByText("Menyu va ma’lumotlar tekshirilmoqda. Qayta urinib ko‘ring.")
      .first()
      .waitFor();
    assert.equal(submitted.length, 1);
    allow();
    await p.waitForFunction(() => freshMenu);
    await p.click("#checkout .sticky button");
    await p.click("#checkout .sticky button");
    await p.waitForSelector(".ticket");
    assert.equal(submitted[1].mode, "pickup");
    assert.equal(submitted[1].lat, undefined);
    assert.deepEqual(errors, []);
    console.log(
      "PASS remembered contact, quick cart, GPS, coordinate import, recipient override, delivery and pickup",
    );
  } finally {
    await b.close();
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
