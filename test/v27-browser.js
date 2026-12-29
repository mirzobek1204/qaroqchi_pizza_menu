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
    const ctx = await browser.newContext({
      reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    ctx.setDefaultTimeout(7500);
    await ctx.route(/^https:/, (r) => r.abort());
    const errors = [];
    ctx.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
    await ctx.addInitScript(
      () =>
        location.protocol.startsWith("http") &&
        sessionStorage.setItem("qp-welcome", "1"),
    );
    const a = await ctx.newPage();
    await a.goto(app.url + "/admin");
    await a.fill("#auth [name=username]", " " + app.credentials.username + " ");
    await a.fill("#auth [name=password]", app.credentials.password);
    await a.click("#auth [type=submit]");
    await a.click('aside [data-act="tab:android"]');
    await a.fill("#publish [name=title]", "Sinov");
    await a.fill("#publish [name=text]", "Xabar");
    await a.click("#publish-save");
    await a.click("#versions [data-id]");
    await a.click(".qp-ask .primary");
    await a.waitForSelector('#versions button:has-text("To‘xtatish")');
    await a.click('aside [data-act="tab:archive"]');
    await a.selectOption("#archive [name=kind]", "products");
    await a.check('#selection input[value="2"]');
    await a.click("#archive-actions button");
    await a.click(".qp-ask .primary");
    await a.waitForSelector('#selection input[value="2"]', {
      state: "detached",
    });
    await a.selectOption("#archive [name=state]", "1");
    await a.check('#selection input[value="2"]');
    await a.click("#archive-actions button");
    await a.click(".qp-ask .primary");
    await a.waitForSelector('#selection input[value="2"]', {
      state: "detached",
    });
    const s = await ctx.newPage();
    await s.setViewportSize({ width: 390, height: 844 });
    await s.goto(app.url);
    await s.click('[data-act="browse"]');
    await s.waitForSelector(".card");
    assert.equal(await s.locator("#cats").getByText("Barchasi").count(), 0);
    assert.equal(await s.locator("#top .location").count(), 0);
    assert.ok(
      await s.evaluate(
        () =>
          document.querySelector("#cats").getBoundingClientRect().bottom <=
          document.querySelector("#search").getBoundingClientRect().top,
      ),
    );
    await s.screenshot({ path: "qa/v27-home.png" });
    await s.click("#cats button");
    await s.click("#cats button");
    assert.equal(await s.locator(".card").count(), 32);
    await s.click('[data-act="add:1"]');
    await s.click("#mobile .cart");
    await s.click("#checkout .sticky button");
    await s.fill("#checkout [name=phone]", "900000000");
    await s.check("#checkout [name=remember]");
    await s.click("#checkout .sticky button");
    await s.fill("[name=address]", "Test ko‘chasi 23");
    await s.click(".landmark summary");
    await s.check("[name=save_address]");
    await s.click('[data-act="confirm-location"]');
    await s.click("#checkout .sticky button");
    await s.click('[data-act^="cancel:"]');
    await s.click(".qp-ask .primary");
    await s.waitForSelector(".ticket .cancelled");
    await s.click(".page-back");
    await s.reload();
    await s.click('[data-act="add:1"]');
    await s.click("#mobile .cart");
    await s.click("#checkout .sticky button");
    assert.equal(
      await s.innerText("#checkout .route span"),
      "Test ko‘chasi 23",
    );
    await s.click("#checkout .sticky button");
    await s.click("#checkout .sticky button");
    await s.waitForSelector(".ticket .new");
    assert.deepEqual(errors, []);
    console.log(
      "PASS authenticated admin, Android announcement, product archive/restore, simplified checkout, modal cancellation, saved delivery and confirmation",
    );
  } finally {
    await browser?.close();
    await app.close();
  }
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
