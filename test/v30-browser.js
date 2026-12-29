"use strict";
const start = require("./fixture"),
  { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const app = await start();
  const browser = await chromium.launch({
    channel: process.env.QP_BROWSER || "chrome",
  });
  const errors = [];
  try {
    const p = await browser.newPage({
        viewport: { width: 390, height: 844 },
        serviceWorkers: "block",
      }),
      a = await browser.newPage({
        viewport: { width: 1366, height: 900 },
        serviceWorkers: "block",
      });
    for (const page of [a, p]) {
      page.setDefaultTimeout(8000);
      page.on("pageerror", (e) => {
        errors.push(e.message);
        console.log("script error", e.message);
      });
      await page.route(/^https:/, (r) => r.abort());
    }
    await p.goto(app.url);
    await p.click("[data-act=browse]");
    await p.click('[data-act="add:1"]');
    await a.request.post(app.url + "/api/admin/login", {
      data: app.credentials,
    });
    await a.goto(app.url + "/admin");
    await a.click('aside [data-act="tab:promo"]');
    await a.click('[data-act="code:0"]');
    await a.fill("#promo [name=code]", "SSE30");
    await a.fill("#promo [name=title]", "Sinov taklifi");
    await a.fill("#promo [name=value]", "15");
    await a.fill("#promo [name=max_uses]", "1");
    await a.check("#promo [name=public_announcement]");
    assert.match(await a.innerText("#campaign-preview"), /15%/);
    await a.click("#promo button[type=submit]");
    await a.waitForSelector('.promo-row:has-text("Qoralama")');
    assert.equal(await p.locator(".campaign-card").count(), 0);
    await a.click('[data-act="pause:1"]');
    await p.waitForSelector(".announcement");
    await p
      .locator(".offers-zone")
      .screenshot({ path: "qa/v3-offer.png", animations: "disabled" });
    await p.click('[data-act^="dismiss-promo:"]');
    await p.reload();
    await p.waitForSelector(".campaign-card");
    assert.equal(await p.locator(".announcement").count(), 0);
    await p.click("#mobile .cart");
    await p.waitForSelector('#promo-options:has-text("Eng foydali")');
    await p.click("#promo-options button");
    await p.waitForSelector('[data-act="remove-promo"]');
    const fits = async () => {
      for (const width of [320, 390, 768, 1366]) {
        await p.setViewportSize({ width, height: 844 });
        assert.equal(
          await p.evaluate(() => {
            const d = document.querySelector(".order-page");
            return (
              d.clientWidth >= d.scrollWidth - 1 &&
              d.clientHeight === innerHeight
            );
          }),
          true,
          "width " + width,
        );
      }
      await p.setViewportSize({ width: 390, height: 844 });
    };
    await fits();
    await p.screenshot({ animations: "disabled", path: "qa/v3-cart.png" });
    const next = () => p.click("#checkout .sticky button");
    await next();
    await p.fill("#checkout [name=phone]", "900000000");
    await p.fill("#checkout [name=name]", "QA User");
    await p.click('[data-act="map-location"]');
    await p.fill("[name=address]", "Beruniy 123");
    await p.click('[data-act="confirm-location"]');
    await p.fill("#checkout [name=comment]", "Sinov");
    await next();
    await p.waitForSelector(".step-3");
    await fits();
    await p.goBack();
    assert.equal(await p.inputValue("[name=comment]"), "Sinov");
    await next();
    await p.waitForSelector(".step-3");
    await p.screenshot({ animations: "disabled", path: "qa/v3-confirm.png" });
    await next();
    await p.waitForSelector(".ticket .new");
    await p.reload();
    await p.waitForSelector(".ticket .new");
    assert.match(
      (await p.innerText(".ticket .total")).replace(/\D/g, ""),
      /38250/,
    );
    assert.equal(await p.locator(".campaign-card").count(), 0);
    for (const status of [
      "accepted",
      "preparing",
      "ready",
      "delivering",
      "done",
    ]) {
      await a.request.post(app.url + "/api/admin/orders/1", {
        data: { status },
      });
      await p.waitForSelector(".ticket ." + status);
    }
    await p.click('[data-act="reorder:1"]');
    await p.waitForSelector(".line");
    assert.equal(
      (await p.innerText("#checkout .sticky")).replace(/\D/g, ""),
      "45000",
    );
    await a.click('aside [data-act="tab:business"]');
    await a.waitForSelector("#ledger meter");
    await a.click('#business summary:has-text("Xarajat qo‘shish")');
    await a.fill("#expense [name=amount]", "1000");
    await a.click("#expense button");

    await a.waitForFunction(() =>
      document
        .querySelector("#ledger")
        .textContent.replace(/\s/g, "")
        .includes("Xarajat1000"),
    );

    const saveForm = async (id) => {
      const [result] = await Promise.all([
        a.waitForResponse(
          (r) =>
            r.url().endsWith("/api/admin/business") &&
            r.request().method() === "POST",
        ),
        a.click("#" + id + " [type=submit]"),
      ]);
      assert.equal(result.status(), 200, id);
    };
    await a.click('#business summary:has-text("Bonus sozlamalari")');
    await a.check("#loyalty [name=enabled]");
    await a.fill("#loyalty [name=percent]", "6");
    await a.fill("#loyalty [name=cap]", "25");
    await saveForm("loyalty");
    await a.click('#business summary:has-text("Ish jadvali")');
    await a.selectOption("#calendar [name=override]", "closed");
    await a.fill("#calendar [name=message]", "Test yopiq");
    await saveForm("calendar");
    await p.waitForSelector("#checkout .sticky button:disabled");
    await a.selectOption("#calendar [name=override]", "off");
    await saveForm("calendar");
    await p.waitForSelector("#checkout .sticky button:enabled");
    await a.click('aside [data-act="tab:menu"]');
    await a.click('[data-act="edit:0"]');
    await a.fill("#product [name=name]", "Oilaviy test");
    await a.setInputFiles("#product [name=file]", "public/assets/logo.webp");
    await a.click("#product details summary");
    await a.check("#product [name=bundle]");
    await a.fill("#product [name=part_1]", "2");
    await a.fill("#product [name=price]", "70000");
    await a.click("#product [type=submit]");
    await a.waitForSelector('.menuitems:has-text("Oilaviy test")');
    await p.click(".page-back");
    await p.waitForSelector('.card:has-text("Oilaviy test") del');
    assert.deepEqual(errors, []);
    console.log(
      "PASS promo draft/preview, SSE activation, dismissal, recommendation, mobile layout, back, tracking, reorder, expense, hours, loyalty settings, combo",
    );
  } finally {
    await browser.close();
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
