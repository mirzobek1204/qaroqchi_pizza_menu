"use strict";
process.env.QP_STRICT_TEST = "1";
const start = require("./fixture"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright"),
  fs = require("node:fs");
const widths = [320, 360, 390, 430, 768, 1440];
(async () => {
  const app = await start(),
    browser = await chromium.launch({
      channel: process.env.QP_BROWSER || "chrome",
    }),
    errors = [];
  try {
    fs.mkdirSync("qa/v31", { recursive: true });
    const tab = async () => {
      const context = await browser.newContext({
        serviceWorkers: "block",
        viewport: { width: 390, height: 844 },
      });
      const p = await context.newPage();
      p.setDefaultTimeout(8000);
      p.on("pageerror", (e) => {
        errors.push(e.message);
        console.log(e.message);
      });
      await p.route(/^https:/, (r) => r.abort());
      return p;
    };
    const p = await tab(),
      admin = await tab();
    const capture = async (p, kind, width) => {
      await p.setViewportSize({ width, height: 900 });
      await p.waitForTimeout(160);
      await p.screenshot({
        path: "qa/v31/" + kind + "-" + width + ".png",
        animations: "disabled",
      });
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        kind + " overflow " + width,
      );
    };
    await admin.goto(app.url + "/admin");
    for (const width of widths) {
      await capture(admin, "login", width);
      const eye = admin.locator(".password-toggle");
      const box = await eye.boundingBox(),
        input = await admin.locator("[name=password]").boundingBox();
      assert.ok(
        Math.abs(box.y + box.height / 2 - input.y - input.height / 2) < 2 &&
          box.height >= 44,
      );
      await eye.press("Space");
      assert.equal(
        await admin.locator("[name=password]").getAttribute("type"),
        "text",
      );
      await eye.click();
    }
    await p.goto(app.url);
    await p.waitForSelector("#welcome");
    await p.keyboard.press("Escape");
    assert.equal(await p.evaluate(() => window.qpBack()), false);
    assert.equal(await p.locator("#welcome").count(), 1);
    assert.equal(await p.locator(".card,.guest,.close").count(), 0);
    for (const width of widths) await capture(p, "register", width);
    await p.fill("[name=given]", "Sinov");
    await p.fill("[name=family]", "Testov");
    await p.fill("[name=phone]", "900000001");
    await p.click("#welcome .sun");
    await p.waitForSelector(".card");
    await p.reload();
    await p.waitForSelector(".card");
    console.log(
      "Chrome menu ms",
      await p.evaluate(() => Math.round(performance.now())),
    );
    for (const width of widths) await capture(p, "menu", width);
    await p.setViewportSize({ width: 390, height: 844 });
    const click = (a) =>
      p
        .locator('[data-act="' + a + '"]:visible')
        .first()
        .click();
    await click("profile");
    assert.equal(
      await p.evaluate(() => window.qpNotifications().promos),
      false,
    );
    await p.click("summary:has-text('Bildirishnomalar')");
    await p.check("#preferences [name=promos]");
    await p.uncheck("#preferences [name=orders]");
    await p.click("#preferences button");
    await p.waitForFunction(() => window.qpNotifications().promos);
    await p.fill("[name=profile_name]", "Sinov Beruniy");
    await p.click("#customer-profile button");
    await p.waitForFunction(() => customerSession.name === "Sinov Beruniy");
    await click("close");
    await click("add:1");
    await p.click("#mobile .cart");
    for (const width of widths) {
      await capture(p, "cart", width);
      const [a, b] = await Promise.all(
        ["input", "button"].map((x) =>
          p.locator(".promo-controls " + x).boundingBox(),
        ),
      );
      assert.ok(
        Math.abs(a.height - b.height) < 1 &&
          (b.x >= a.x + a.width || b.y >= a.y + a.height),
        "promo " + width,
      );
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await p.click("#checkout .sticky button");
    await click("mode:pickup");
    await p.click("#checkout .sticky button");
    await p.click("#checkout .sticky button");
    await p.waitForSelector(".ticket");
    await p.waitForFunction(() => orders.length === 1);
    assert.deepEqual(await p.evaluate(() => window.qpNotifications()), {
      promos: true,
      orders: [],
    });
    const svc = require("../server/services/orders");
    for (let i = 2; i <= 30; i++)
      await svc.create("qa" + i, {
        mode: "pickup",
        name: "Sinov " + i,
        phone: "+998900000002",
        payment: "naqd",
        items: [{ id: 1, sizeId: 1, qty: 1, price: 45000 }],
        total: 45000,
        key: crypto.randomUUID(),
      });
    await admin.request.post(app.url + "/api/admin/login", {
      data: app.credentials,
    });
    await admin.reload();
    await admin.click('aside [data-act="tab:orders"]');
    await admin.waitForSelector(".lane article");
    assert.equal(await admin.locator(".lane article").count(), 30);
    assert.equal(
      await admin.locator(".lane article").first().getAttribute("data-order"),
      "1",
    );
    for (const width of widths) await capture(admin, "board", width);
    process.env.SITE_URL = "https://qaroqchi-pizza-x9de.onrender.com";
    await admin.click('[data-act="order-detail:1"]');
    await admin.waitForSelector(".order-detail");
    await capture(admin, "detail", 390);
    await admin.click("#order-actions summary");
    await admin.fill("#prep", "15");
    await admin.click('[data-act="estimate:1"]');
    await admin.waitForSelector(".order-detail .deadline");
    await admin.click("dialog .close");
    await admin.setViewportSize({ width: 1440, height: 900 });
    await admin.click('[data-act="receipt:1"]');
    await admin.waitForSelector(".receipt");
    assert.match(
      (await admin.innerText(".receipt")).replace(/\s/g, ""),
      /45000/,
    );
    await admin.evaluate(() => {
      const qr = document.querySelector(".receipt footer img");
      window.printChecks = [];
      window.addEventListener("beforeprint", () => {
        window.printChecks.push(
          qr === document.querySelector("#print-copy footer img") &&
            qr.complete &&
            qr.naturalWidth > 1,
        );
      });
    });
    for (const paper of ["58", "80", "A4"]) {
      await admin.selectOption("#paper", paper);
      await admin.waitForFunction(() =>
        [...document.querySelectorAll(".receipt img")].every(
          (x) => x.naturalWidth > 1,
        ),
      );
      const pdf = await admin.pdf({
        width: paper === "A4" ? "210mm" : paper + "mm",
        height: "297mm",
        path: "qa/v31/" + paper + ".pdf",
      });
      assert.ok(pdf.length > 3000);
      await admin.waitForSelector(".print-preview .receipt footer img");
      assert.equal(await admin.evaluate(() => window.printChecks.at(-1)), true);
      await admin.screenshot({ path: "qa/v31/receipt-" + paper + ".png" });
    }
    const other = await p.context().newPage();
    other.setDefaultTimeout(8000);
    await other.route(/^https:/, (r) => r.abort());
    await other.goto(app.url);
    await other.waitForSelector(".ticket");
    await other.click('[data-act="close"]:visible');
    await other.locator('[data-act="profile"]:visible').first().click();
    await other.waitForSelector("#customer-profile");
    await click("close");
    await click("profile");
    await click("customer-logout");
    await p.click("dialog.qp-ask .primary");
    await Promise.all(
      [p, other].map((page) => page.waitForSelector("#welcome")),
    );
    assert.equal(
      await other.locator(".ticket,#customer-profile,.card").count(),
      0,
    );
    assert.equal(await other.evaluate(() => read("orders-cache", null)), null);
    assert.deepEqual(errors, []);
    console.log(
      "PASS mandatory signup, profile, checkout, 30 orders, eye, promo, 6 widths, 3 PDF formats",
    );
  } finally {
    await browser.close();
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
