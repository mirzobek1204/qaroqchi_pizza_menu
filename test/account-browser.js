const assert = require("node:assert/strict");
const start = require("./fixture");
const { chromium } = require("playwright");
const click = async (page, act) => {
  if (act.startsWith("tab:") && (await page.locator("aside").isHidden()))
    await page.click("header [data-act=sidebar]");
  return page
    .locator('[data-act="' + act + '"]:visible')
    .first()
    .click();
};
const fits = async (page) =>
  assert.deepEqual(
    await page.evaluate(() => [
      document.documentElement.scrollWidth - innerWidth,
      ...Array.from(
        document.querySelectorAll("dialog[open]"),
        (el) => el.scrollWidth - el.clientWidth,
      ),
    ]),
    (await page.locator("dialog[open]").count()) ? [0, 0] : [0],
  );
async function main() {
  const { db, url, credentials, close } = await start();
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.QP_BROWSER || "chrome",
    });
    const ctx = await browser.newContext({
      viewport: { width: 320, height: 780 },
      geolocation: { latitude: 41.697, longitude: 60.747 },
      permissions: ["geolocation", "clipboard-read", "clipboard-write"],
      serviceWorkers: "block",
    });
    const staff = await browser.newContext({
      viewport: { width: 320, height: 780 },
      serviceWorkers: "block",
    });
    const errors = [];
    for (const c of [ctx, staff]) {
      c.setDefaultTimeout(5000);
      await c.route(/^https:/, (route) => route.abort());
      c.on("page", (p) => {
        p.on("pageerror", (e) => errors.push(e.message));
        p.on("console", (msg) => {
          if (msg.type() === "error" && !msg.text().includes("ERR_FAILED"))
            errors.push(msg.text().slice(0, 90));
        });
      });
    }
    const a = await staff.newPage(),
      s = await ctx.newPage();
    await staff.request.post(url + "/api/admin/login", { data: credentials });
    await a.goto(url + "/admin");
    await click(a, "tab:promo");
    await click(a, "code:0");
    await fits(a);
    await a.fill("#promo [name=code]", "YANGI");
    await a.selectOption("#promo [name=type]", "fixed");
    await a.fill("#promo [name=value]", "3000");
    await a.fill("#promo [name=title]", "Beruniy uchun");
    await a.fill(
      "#promo [name=expires_at]",
      new Date(Date.now() + 18180000).toISOString().slice(0, 16),
    );
    await a.check("[name=public_announcement]");
    await a.selectOption("#promo [name=state]", "active");
    await a.click("#promo [type=submit]");
    await a.waitForSelector('[data-act="code:1"]');
    await fits(a);
    await s.addInitScript(() => {
      window.maps = [];
      class YMap {
        constructor(el, o) {
          this.el = el;
          this.o = o;
          this.layers = [];
          window.maps.push(this);
          el.dataset.ready = "true";
        }
        addChild(layer) {
          this.layers.push(layer);
        }
        destroy() {
          this.gone = true;
        }
        setLocation(p) {
          this.next = p;
        }
      }
      window.ymaps3 = {
        ready: Promise.resolve(),
        YMap,
        YMapDefaultSchemeLayer: class {},
        YMapDefaultFeaturesLayer: class {},
        YMapMarker: class {
          constructor(o) {
            this.o = o;
          }
          update(o) {
            this.next = o;
          }
        },
        YMapListener: class {
          constructor(o) {
            this.o = o;
          }
        },
      };
    });
    await s.goto(url);
    await s.click('[data-act="browse"]');
    await s.waitForSelector(".campaign-card");
    await fits(s);
    assert.match(await s.innerText(".campaign-countdown"), /soniya/);
    assert.equal(await s.locator("#hero img").count(), 1);
    await s.waitForSelector(".campaign-card");
    await s.bringToFront();
    await click(s, "copy-promo:YANGI");
    assert.equal(
      await s.evaluate(() => navigator.clipboard.readText()),
      "YANGI",
    );
    await click(s, "add:1");
    await click(s, "profile");
    await fits(s);
    await s.fill("[name=customer_phone]", "+998901230011");
    await s.fill("[name=customer_name]", "Sinov");
    await s.click("#customer-phone button");
    const code = (await s.innerText("#customer-otp .warn")).match(/\d{6}/)[0];
    assert.ok(await s.isDisabled("[data-act=customer-resend]"));
    await click(s, "close");
    await click(s, "profile");
    assert.equal(await s.locator("#customer-otp").count(), 1);
    await s.fill("[name=otp]", code);
    await s.click("#customer-otp .primary");
    await s.waitForSelector("dialog", { state: "hidden" });
    await s.waitForSelector('#top .profile:has-text("Profilim")', {
      state: "attached",
    });
    await click(s, "profile");
    await fits(s);
    await s.fill("[name=profile_name]", "Sinovbek");
    await s.click("#customer-profile button");
    await s.waitForSelector("#customer-profile [value=Sinovbek]");
    await s.screenshot({ path: "qa/account-320.png" });
    await s.click("dialog [data-act=location]");
    await fits(s);
    await s.fill("[name=address]", "Beruniy markazi");
    await click(s, "gps-location");
    await s.waitForSelector('#pin-readout:has-text("41.697")');
    await s.evaluate(() => maps.at(-1).layers[2].o.onDragEnd([60.748, 41.698]));
    // The profile editor opens the saved-address section automatically.
    assert.ok(await s.isVisible(".landmark[open] [name=apartment]"));
    await s.fill("[name=apartment]", "15");
    await s.fill("[name=landmark]", "Bog‘ yonida");
    await s.check("[name=save_address]");
    await click(s, "confirm-location");
    await s.waitForSelector(".saved-list");
    await click(s, "close");
    assert.equal(
      await s.evaluate(() => localStorage.getItem("qaroqchi-location")),
      null,
    );
    await click(s, "fav:1");
    await s.waitForSelector(".card .liked");
    await s.reload();
    await s.waitForSelector(".card .liked");
    await click(s, "use-promo:YANGI");
    await s.waitForSelector("#checkout");
    await fits(s);
    assert.equal(await s.locator(".line").count(), 1);
    await s.waitForSelector("[data-act=remove-promo]");
    await s.click("#checkout .sticky button");
    assert.equal(await s.inputValue("[name=name]"), "Sinovbek");
    await click(s, "address:1");
    await s.waitForSelector('#checkout .route:has-text("Beruniy markazi")');
    assert.equal(await s.innerText("#checkout .free"), "BEPUL");
    assert.match(
      (await s.innerText("#checkout .sticky")).replace(/\D/g, ""),
      /42000/,
    );
    await s.click("#checkout .sticky button");
    await s.waitForSelector(".step-3");
    await s.click("#checkout .sticky button");
    await s.waitForSelector(".ticket");
    await click(a, "tab:orders");
    await a.waitForSelector(".directions");
    await fits(a);
    for (const provider of ["Yandex Maps", "Google Maps"])
      assert.match(
        decodeURIComponent(
          await a.getByText(provider, { exact: true }).getAttribute("href"),
        ),
        /41.698,60.748/,
      );
    for (const state of [
      "accepted",
      "preparing",
      "ready",
      "delivering",
      "done",
    ]) {
      if (state === "preparing") await click(a, "lane:1");
      if (state === "done") await click(a, "lane:2");
      await click(a, "advance:1:" + state);
    }
    await click(s, "review:1");
    assert.equal(await s.locator("#review select").count(), 0);
    await s.click("#review button");
    assert.equal(await s.locator("#review:invalid").count(), 1);
    for (let i = 1; i <= 5; i++) {
      await s
        .locator(".stars label")
        .nth(i - 1)
        .click();
      assert.equal(await s.locator(".stars .lit").count(), i);
      assert.ok((await s.innerText("#review output")).includes(i + "/5"));
    }
    await fits(s);
    await s.screenshot({ path: "qa/v26/rating.png", animations: "disabled" });
    await click(a, "tab:reviews");
    await a.selectOption("#search [name=rating]", "5");
    await a.waitForSelector("#ratingStats h3");
    await s.fill("#review textarea", "Ajoyib");
    await s.click("#review button");
    await a.waitForSelector('#list article:has-text("Ajoyib")');
    await a.waitForSelector('#ratingStats h3:has-text("5.00")');
    await fits(a);
    await click(a, "tab:reports");
    await a.waitForSelector("#chart meter");
    await a.selectOption("[name=range]", "custom");
    await a.waitForSelector('#excel[href*="period=custom"]');
    for (const option of await a
      .locator("[name=graph] option")
      .evaluateAll((nodes) => nodes.map((n) => n.value))) {
      await a.selectOption("[name=graph]", option);
      await fits(a);
    }
    await a.waitForSelector('#chart:has-text("YANGI")');
    await click(a, "tab:orders");
    await click(a, "lane:3");
    await a.waitForSelector('.rating:has-text("Ajoyib")');
    await s.waitForSelector('.ticket:has-text("Ajoyib")');
    await click(s, "close");
    await click(a, "tab:customers");
    await a.fill("#customer-query", "sinov");
    await click(a, "customer-history:1");
    await a.waitForSelector("dialog .total");
    await click(a, "close");
    await click(a, "tab:promo");
    await click(a, "history:1");
    await a.waitForSelector("dialog article");
    await click(a, "close");
    await click(a, "pause:1");
    await a.waitForSelector('.promo-row:has-text("To‘xtatilgan")');
    await click(a, "promo-archive:1");
    await a.click(".qp-ask .primary");
    await a.waitForSelector(".promo-row .cancelled:has-text('Arxiv')");
    assert.equal(
      (await db.prepare("SELECT is_active FROM products WHERE id=1").get())
        .is_active,
      1,
    );
    await click(a, "tab:settings");
    assert.equal(await s.locator("[data-footer-map]").count(), 1);
    await a.fill("[name=restaurantLat]", "41.68721");
    await a.fill("[name=restaurantLng]", "60.739834");
    await a.fill("[name=address]", "Sinov manzili");
    await a.fill("[name=mapUrl]", "https://maps.app.goo.gl/test");
    await a.fill("[name=start]", "21:00");
    await a.fill("[name=end]", "04:00");
    await a.check("[name=automatic]");
    await a.click("#settings [type=submit]");
    await s.waitForSelector("footer:has-text('Sinov manzili')");
    assert.match(await s.innerText("footer"), /21:00 – 04:00/);
    assert.equal(
      await s.getByText("Xaritada ko‘rish").getAttribute("href"),
      "https://maps.app.goo.gl/test",
    );
    assert.match(
      decodeURIComponent(
        await s.getByText("Yo‘nalish olish").getAttribute("href"),
      ),
      /destination=41.68721,60.739834/,
    );
    await click(a, "menu-qr");
    await a.waitForFunction(
      () => document.querySelector(".qr")?.naturalWidth > 0,
    );
    await s.locator("footer").scrollIntoViewIfNeeded();
    await s.waitForSelector("[data-footer-map][data-ready]");
    assert.deepEqual(
      await s.evaluate(() => maps.at(-1).o.location.center),
      [60.739834, 41.68721],
    );
    await click(s, "profile");
    await click(s, "customer-logout");
    await s.waitForSelector('#top .profile:has-text("Kirish")', {
      state: "attached",
    });
    assert.equal(
      (await (await ctx.request.get(url + "/api/orders")).json()).length,
      0,
    );
    // Simulate the one-send preview UI over the isolated mock fixture.
    await db
      .prepare("UPDATE customer_otps SET created_at=? WHERE phone=?")
      .run(new Date(Date.now() - 61000).toISOString(), "+998901230011");
    let loginCode,
      requests = 0;
    await s.route(url + "/api/customer/me", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: {
          ...(await response.json()),
          manualSms: { available: !requests },
        },
      });
    });
    await s.route(url + "/api/customer/request-code", async (route) => {
      requests++;
      const response = await route.fetch();
      loginCode = (await response.json()).devCode;
      await route.fulfill({ response, json: { ok: true } });
    });
    await s.reload();
    await click(s, "profile");
    await s.waitForSelector("#customer-phone .warn");
    await s.fill("[name=customer_phone]", "+998901230011");
    await s.click("#customer-phone .primary");
    await s.waitForSelector("#customer-otp");
    assert.equal(await s.locator("[data-act=customer-resend]").count(), 0);
    await s.reload();
    await click(s, "profile");
    await s.fill("[name=otp]", loginCode);
    await s.click("#customer-otp .primary");
    await s.waitForSelector("dialog", { state: "hidden" });
    await click(s, "profile");
    await s.waitForSelector("#customer-profile [value=Sinovbek]");
    await click(s, "customer-logout");
    await s.waitForSelector("dialog", { state: "hidden" });
    await click(s, "profile");
    await s.waitForSelector("#customer-phone .primary:disabled");
    assert.equal(requests, 1);
    await click(a, "close");
    await a.uncheck("[name=automatic]");
    await Promise.all([
      a.waitForResponse((r) => r.url() === url + "/api/admin/settings"),
      a.click("#settings [type=submit]"),
    ]);
    const f = await staff.newPage();
    await f.route(url + "/api/map-config", (r) =>
      r.fulfill({ json: { search: false } }),
    );
    await f.goto(url);
    await f.click("[data-act=browse]");
    await click(f, "add:1");
    await click(f, "cart");
    await f.click("#checkout .sticky button");
    await click(f, "map-location");
    await f.waitForSelector(".leaflet-container");
    await f.locator("#location-map").click({ position: { x: 90, y: 100 } });
    await f.waitForSelector("#pin-readout:not(:empty)");
    await f.fill("[name=address]", "Beruniy ko‘chasi");
    await click(f, "confirm-location");
    await f.waitForSelector("#location-map", { state: "detached" });
    assert.ok(
      !(await f.evaluate(() => localStorage.getItem("qaroqchi-saved-address"))),
    );
    const manual = await staff.newPage();
    await manual.goto(url);
    await click(manual, "cart");
    await manual.click("#checkout .sticky button");
    await click(manual, "map-location");
    await manual.waitForSelector(".map-fallback", { timeout: 12000 });
    await manual.fill("[name=address]", "Sinov, 123");
    await click(manual, "confirm-location");
    assert.equal(await manual.innerText("#checkout .route span"), "Sinov, 123");
    assert.deepEqual(errors, []);
    console.log(
      "PASS account, consent, favorites, preserved cart, GPS, Yandex drag, Leaflet click, manual fallback, campaign, order, reviews, history, admin, QR and logout",
    );
  } finally {
    await browser?.close();
    await close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
