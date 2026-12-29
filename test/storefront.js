"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
process.env.QP_TEST_PG = "0";
process.env.QP_MAP_FIXTURE = "1";
const start = require("./fixture");
const sizes = [
  [320, 568],
  [360, 800],
  [375, 812],
  [390, 844],
  [412, 915],
  [414, 896],
  [430, 932],
  [768, 1024],
  [820, 1180],
  [1024, 768],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
];
async function main() {
  const app = await start();
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.QP_BROWSER || "chrome",
    });
    const ctx = await browser.newContext({
      reducedMotion: "reduce",
      serviceWorkers: "block",
      hasTouch: true,
      timezoneId: "America/Los_Angeles",
    });
    const errors = [];
    ctx.setDefaultTimeout(6500);
    await ctx.route("**/*", (r) =>
      r
        .request()
        .url()
        .startsWith(app.url + "/")
        ? r.continue()
        : r.abort(),
    );
    await ctx.addInitScript(
      () =>
        location.protocol.startsWith("http") &&
        sessionStorage.setItem("qp-welcome", "1"),
    );
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text().slice(0, 120));
    });
    const click = (a) =>
      p
        .locator('[data-act="' + a + '"]:visible')
        .first()
        .click();
    async function fits(label) {
      const bad = await p.evaluate(() =>
        [
          document.documentElement,
          ...document.querySelectorAll(
            "dialog[open],#top,.card,.segments button,.location-card,.footer-grid,.footer-bottom,.buy-row,.line,.stars",
          ),
        ]
          .filter((e) => e.scrollWidth > e.clientWidth + 1)
          .map((el) => [
            el.className || el.tagName,
            el.clientWidth,
            el.scrollWidth,
          ]),
      );
      assert.equal(
        bad.length,
        0,
        label + " " + JSON.stringify(bad.slice(0, 4)),
      );
    }
    await p.goto(app.url);
    await p.waitForSelector(".card");
    await p.evaluate(() => document.fonts.ready);
    const menu = await (await ctx.request.get(app.url + "/api/menu")).json();
    assert.equal(await p.locator(".card").count(), menu.products.length);
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await p.evaluate(() => scrollTo(0, 0));
      await fits("page " + width);
      if (width <= 430) {
        const hero = await p.locator("#hero").boundingBox(),
          cat = await p.locator("#cats button").first().boundingBox();
        assert.ok(
          hero.height >= 340 && hero.height <= 470,
          width + " hero " + hero.height,
        );
        assert.ok(
          cat.height >= 52 && cat.height <= 70,
          width + " cats " + cat.height,
        );
        assert.ok(
          await p
            .locator(".card .segments button")
            .evaluateAll((rows) => rows.every((r) => r.offsetHeight <= 36)),
          "wrapped prices " + width,
        );
        assert.equal(
          await p
            .locator(".grid")
            .evaluate(
              (e) => getComputedStyle(e).gridTemplateColumns.split(" ").length,
            ),
          2,
        );
      }
      await p.screenshot({ path: "qa/v26/screens/home-" + width + ".png" });
      await p.locator(".card .cover").first().click();
      await fits("detail " + width);
      await p.keyboard.press("Escape");
      await p.waitForSelector("dialog", { state: "hidden" });
      assert.ok(
        await p
          .locator(".card .cover")
          .first()
          .evaluate((el) => el === document.activeElement),
      );
      if (!(await p.locator(".badge:not([hidden])").count()))
        await click("add:1");
      await click("cart");
      await click("map-location");
      await fits("address " + width);
      await click("expand-map");
      await fits("fullscreen " + width);
      const map = await p.locator("#location-map").boundingBox();
      assert.equal(map.y, 0);
      assert.equal(map.height, height);
      await p.keyboard.press("Escape");
      await click("close");
    }
    console.log(
      "14 viewports, focus, hero, categories, cards, address and fullscreen PASS",
    );
    await p.setViewportSize({ width: 390, height: 844 });
    await p.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
      document.querySelector(".card h3").textContent =
        "Qo‘shimchalar bilan juda uzun nomli maxsus tayyorlangan taom";
    });
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await fits("200% " + width);
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await fits("200%");
    await p.screenshot({ path: "qa/v26/zoom.png" });
    await click("profile");
    await fits("200% login");
    await click("close");
    await p.evaluate(() => (document.documentElement.style.fontSize = ""));
    if (!(await p.locator(".badge:not([hidden])").count()))
      await click("add:1");
    await click("cart");
    await click("map-location");
    for (const code of [1, 2, 3]) {
      await p.evaluate(
        (code) =>
          Object.defineProperty(navigator, "geolocation", {
            configurable: true,
            value: {
              getCurrentPosition(_, err) {
                err({ code });
              },
            },
          }),
        code,
      );
      await click("gps-location");
      assert.match(await p.innerText("#notice"), /Manzilni yozing/);
    }
    await p.fill("#place-search", "Namuna");
    await p.press("#place-search", "Enter");
    await p.waitForFunction(() =>
      document.querySelector("[name=address]").value.includes("Namuna"),
    );
    await p.fill("#place-search", "Sinov");
    await p.waitForSelector(".place-option:has-text('12')");
    await p.locator(".place-option").last().click();
    assert.match(await p.inputValue("[name=address]"), /18/);
    await p.fill("[name=address]", "Qo‘lda kiritilgan yangi manzil");
    await p.locator("#location-map").click({ position: { x: 102, y: 124 } });
    await p.waitForTimeout(450);
    assert.match(await p.inputValue("[name=address]"), /Qo‘lda/);
    await click("confirm-location");
    await click("remove:0");
    await click("close");
    for (const item of menu.products[0].sizes) {
      await click("size:1:" + item.id);
      assert.equal(
        Number((await p.innerText(".card .selected-price")).replace(/\D/g, "")),
        item.price,
      );
    }
    await click("size:1:2");
    await click("add:1");
    await click("qty:p1:1");
    assert.equal(await p.innerText("#mobile .badge"), "2");
    await click("size:1:3");
    await click("add:1");
    await click("qty:p1:-1");
    await p.waitForSelector('[data-act="add:1"]');
    await click("size:1:2");
    assert.equal(await p.innerText(".card .counter b"), "2");
    await click("cart");
    await fits("cart");
    const height = async () => (await p.locator("dialog").boundingBox()).height;
    assert.ok((await height()) > 422 && (await height()) < 507);
    const drag = async (distance) => {
      const { x, y, width, height } = await p.locator(".grip").boundingBox();
      await p.mouse.move(x + width / 2, y + height / 2);
      await p.mouse.down();
      await p.mouse.move(x + width / 2, y + height / 2 + distance, {
        steps: 8,
      });
      await p.mouse.up();
    };
    await drag(-150);
    await p.waitForSelector("dialog[data-tall]");
    assert.ok((await height()) > 700);
    await drag(160);
    await p.waitForSelector("dialog:not([data-tall])");
    assert.ok((await height()) < 510);
    await p.screenshot({ path: "qa/v26/cart.png" });

    assert.match(
      (await p.innerText("#checkout .sticky")).replace(/\D/g, ""),
      /160000/,
    );
    await drag(120);
    await p.waitForSelector("dialog", { state: "hidden" });
    await click("orders");
    const compact = async (selector) => {
      const box = await p.locator(selector).boundingBox();
      assert.equal(Math.round(box.y + box.height), 844);
      assert.ok(box.height < 520, selector + " should fit its content");
    };
    await compact("dialog.empty-orders");
    await click("close");
    await click("profile");
    await compact("dialog.auth-dialog");
    await p.fill("[name=customer_phone]", "+9989");
    await p.click("#customer-phone .primary");
    await p.waitForSelector("[aria-invalid=true]");
    await p.click(".guest");
    await p.waitForSelector("dialog", { state: "hidden" });
    await p.evaluate(() => scrollTo(0, 0));
    assert.equal(await p.locator(".hero-layer").count(), 1);
    assert.equal(
      await p.locator(".hero-layer").getAttribute("src"),
      "/assets/banner.webp",
    );
    assert.match(
      await p.textContent("#hero h1"),
      /Eng mazali pizzalar siz uchun!/,
    );
    assert.equal(await p.locator("#hero button").count(), 1);
    await p.click("#hero .hero-cta");
    assert.ok(
      await p.evaluate(
        () => document.querySelector("#cats").getBoundingClientRect().top < 30,
      ),
    );
    const actual = await p.innerText("#beruniy");
    assert.equal(
      actual,
      await p.evaluate(() =>
        new Intl.DateTimeFormat("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Tashkent",
        }).format(new Date()),
      ),
    );
    assert.deepEqual(errors, []);
    const admin = await ctx.request.post(app.url + "/api/admin/login", {
      data: app.credentials,
    });
    assert.ok(admin.ok());
    await app.db.prepare("UPDATE sessions SET expires=0").run();
    assert.equal(
      (await ctx.request.get(app.url + "/api/admin/orders")).status(),
      401,
    );
    console.log(
      "PASS zoom, address selection and manual override, variant totals, OTP validation, clock and admin expiry",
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
