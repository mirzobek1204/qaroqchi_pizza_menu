const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { randomUUID } = require("node:crypto");
const start = require("./fixture");
(async () => {
  const app = await start();
  const browser = await chromium.launch(
    process.env.QP_BROWSER_PATH
      ? { executablePath: process.env.QP_BROWSER_PATH }
      : { channel: process.env.QP_BROWSER || "chrome" },
  );
  try {
    const staff = await browser.newContext({ serviceWorkers: "block" });
    const second = await browser.newContext({ serviceWorkers: "block" });
    for (const ctx of [staff, second])
      assert.equal(
        (
          await ctx.request.post(app.url + "/api/admin/login", {
            data: app.credentials,
          })
        ).status(),
        200,
      );
    const p = await staff.newPage(),
      other = await second.newPage();
    let rings = 0;
    await p.exposeFunction("alarmStart", () => rings++);
    await p.addInitScript(() => {
      for (const type of [AudioBufferSourceNode, OscillatorNode]) {
        const start = type.prototype.start;
        type.prototype.start = function (...args) {
          const result = start.apply(this, args);
          if (this.context.state === "running") window.alarmStart();
          return result;
        };
      }
    });
    for (const page of [p, other]) {
      await page.route(/^https:/, (r) => r.abort());
      await page.goto(app.url + "/admin");
      await page.waitForSelector(".metrics");
    }
    await p.locator('#tools [data-act="enable"]').click();
    const submit = async (phone) => {
      const ctx = await browser.newContext();
      await ctx.request.get(app.url + "/api/menu");
      const r = await ctx.request.post(app.url + "/api/orders", {
        data: {
          key: randomUUID(),
          name: "QA",
          phone,
          mode: "pickup",
          payment: "naqd",
          items: [{ id: 1, sizeId: 1, qty: 1, price: 45000 }],
          total: 45000,
        },
      });
      assert.equal(r.status(), 201);
      const { id } = await r.json();
      await ctx.close();
      return id;
    };
    const first = await submit("+998901111111");
    await p
      .locator('[data-act="order-detail:' + first + '"]')
      .first()
      .waitFor();
    await p.waitForTimeout(3900);
    assert.ok(rings >= 2, "alarm repeats before opening");
    const secondId = await submit("+998901111112");
    const firstRings = rings;
    const seenFirst = other.waitForResponse(
      (r) =>
        r.url().endsWith("/api/admin/orders/" + first + "/seen") &&
        r.status() === 200,
    );
    await other
      .locator('[data-act="order-detail:' + first + '"]')
      .first()
      .click();
    assert.equal(
      (
        await (
          await second.request.get(app.url + "/api/admin/orders/" + first)
        ).json()
      ).admin_seen,
      0,
    );
    await other.click('[data-act="ack:' + first + '"]');
    await seenFirst;
    assert.equal(
      (
        await (
          await second.request.get(app.url + "/api/admin/orders/" + first)
        ).json()
      ).admin_seen,
      1,
    );
    await p.waitForTimeout(3500);
    const before = rings;
    assert.ok(before > firstRings, "second unseen order keeps alarm running");
    await other.locator('[data-act="close"]').first().click();
    const seenSecond = other.waitForResponse(
      (r) =>
        r.url().endsWith("/api/admin/orders/" + secondId + "/seen") &&
        r.status() === 200,
    );
    await other
      .locator('[data-act="order-detail:' + secondId + '"]')
      .first()
      .click();
    await other.click('[data-act="ack:' + secondId + '"]');
    await seenSecond;
    await p.waitForTimeout(3600);
    assert.ok(
      rings <= before + 1,
      "alarm stops after final unseen order is acknowledged",
    );
    const stopped = rings;
    await p.waitForTimeout(3500);
    assert.equal(rings, stopped);
    console.log(
      "PASS alarm repeats and explicit acknowledgment on another device stops it",
    );
  } finally {
    await browser.close();
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
