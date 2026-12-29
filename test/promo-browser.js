"use strict";
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const start = require("./fixture");
(async () => {
  const app = await start(),
    browser = await chromium.launch({
      channel: process.env.QP_BROWSER || "chrome",
    });
  try {
    const staff = await browser.newContext();
    await staff.request.post(app.url + "/api/admin/login", {
      data: app.credentials,
    });
    const create = async (data) => {
      const r = await staff.request.post(app.url + "/api/admin/catalog", {
        data: {
          action: "promo",
          type: "fixed",
          value: 2500,
          minimum: 0,
          public_announcement: true,
          ...data,
        },
      });
      assert.equal(r.status(), 200);
    };
    const customer = await browser.newPage({
      serviceWorkers: "block",
      viewport: { width: 360, height: 760 },
      hasTouch: true,
      isMobile: true,
    });
    await customer.route(/^https:/, (r) => r.abort());
    customer.setDefaultTimeout(10000);
    await customer.addInitScript(() => {
      localStorage.setItem("qaroqchi-welcomed", "true");
      localStorage.setItem(
        "qaroqchi-saved-address",
        JSON.stringify({ address: "Test 123" }),
      );
      localStorage.setItem(
        "qaroqchi-guest-contact",
        JSON.stringify({ name: "Test", phone: "+998901231212" }),
      );
    });
    await customer.goto(app.url);
    await customer.waitForSelector(".card");
    await create({ code: "HIDDEN", public_announcement: false });
    await create({
      code: "TIMED",
      starts_at: new Date(Date.now() + 1900).toISOString(),
      expires_at: new Date(Date.now() + 6000).toISOString(),
    });
    await create({ code: "PUBLIC", announce: false });
    const count = () => customer.locator(".campaign-card").count();
    await customer.waitForSelector(".campaign-card:has-text('PUBLIC')");
    assert.equal(await count(), 1);
    assert.match(
      await customer.locator("#promo-spotlight").innerText(),
      /PUBLIC/,
    );
    assert.match(
      await customer.locator("#promo-spotlight").innerText(),
      /Har bir raqamga 1 marta/,
    );
    assert.equal(await customer.locator(".announcement").count(), 0);
    await customer.waitForSelector(".campaign-card:has-text('TIMED')");
    await customer.waitForSelector(".announcement");
    assert.equal(await count(), 2);
    await customer.tap("[data-act=slide-promo]");
    await customer.waitForSelector(".campaign-card:has-text('TIMED')", {
      state: "detached",
    });
    assert.equal(await count(), 1);
    await customer.tap('[data-act="add:1"]');
    await customer.tap("#mobile .cart");
    await customer.fill("#checkout [name=code]", "HIDDEN");
    await customer.tap('#checkout [data-act="promo"]');
    await customer.waitForSelector('[data-act="remove-promo"]');
    await customer.tap('[data-act="remove-promo"]');
    await customer.waitForSelector("#promo-options button");
    await customer.tap("#promo-options button");
    await customer.waitForSelector('[data-act="remove-promo"]');
    const next = () => customer.tap("#checkout .sticky button");
    const begin = Date.now();
    await next();
    await next();
    await customer.waitForSelector(".step-3");
    await next();
    await customer.waitForSelector(".ticket .new");
    console.log(
      "PASS private manual application, removal, public replacement, timed activation and expiry, announcement switch, carousel, stored guest checkout. Automated cart to receipt ms",
      Date.now() - begin,
    );
  } finally {
    await browser.close();
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
