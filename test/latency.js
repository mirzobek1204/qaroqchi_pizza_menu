const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const start = require("./fixture");
const stamp = () => performance.timeOrigin + performance.now();
const fs = require("node:fs");
function summary(values) {
  const a = values.toSorted((x, y) => x - y),
    n = a.length;
  return [
    a[0],
    (a[Math.floor(n / 2)] + a[Math.ceil(n / 2) - 1]) / 2,
    a[Math.ceil(n * 0.95) - 1],
    a.at(-1),
  ].map((n) => +n.toFixed(3));
}
async function run() {
  const app = await start();
  let browser;
  try {
    const errors = [],
      streams = [];
    app.server.on("request", (req, res) => {
      if (req.url === "/api/admin/events") streams.push(res);
    });
    browser = await chromium.launch({
      channel: process.env.QP_BROWSER || "chrome",
    });
    async function admin() {
      const ctx = await browser.newContext({
        viewport: { width: 1440, height: 960 },
      });
      assert.ok(
        (
          await ctx.request.post(app.url + "/api/admin/login", {
            data: app.credentials,
          })
        ).ok(),
      );
      const p = await ctx.newPage();
      p.setDefaultTimeout(7000);
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(app.url + "/admin");
      await p.waitForSelector("#health.up");
      await p.click('aside [data-act="tab:orders"]');
      await p.waitForSelector("#search");
      await p.evaluate(() => {
        window.receipts = [];
        addEventListener("qp-order-visible", ({ detail }) => {
          const card = document.querySelector(
            '[data-order="' + detail.id + '"]',
          );
          const sample = { ...detail };
          window.receipts.push(sample);
          requestAnimationFrame(() => {
            const rect = document
              .querySelector('[data-order="' + detail.id + '"]')
              ?.getBoundingClientRect();
            sample.visible = rect?.height > 0 && rect.width > 0;
            sample.frame = performance.timeOrigin + performance.now();
          });
        });
      });
      return p;
    }
    const a = await admin(),
      b = await admin();
    await a.bringToFront();
    await a.click('#tools [data-act="enable"]');
    await a.waitForTimeout(300);
    // Align process and browser clocks using the shortest local round trip.
    let rtt = Infinity,
      offset;
    for (let i = 0; i < 25; i++) {
      const t0 = stamp();
      const browserTime = await a.evaluate(
        () => performance.timeOrigin + performance.now(),
      );
      const t1 = stamp();
      if (t1 - t0 < rtt) {
        offset = (t1 + t0) / 2 - browserTime;
        rtt = t1 - t0;
      }
    }
    const url = app.url + "/api/";

    const starts = new Map();
    async function create() {
      const cookie = (await fetch(url + "menu")).headers
        .get("set-cookie")
        .split(";")[0];
      const body = JSON.stringify({
        name: "QA",
        phone: "+998900000000",
        mode: "pickup",
        key: crypto.randomUUID(),
        payment: "naqd",
        items: [{ id: 1, sizeId: 1, price: 45000, qty: 1 }],
        total: 45000,
      });
      const t = stamp();
      const response = await fetch(url + "orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body,
      });
      assert.equal(response.status, 201);
      const { id } = await response.json();
      starts.set(id, t);
    }
    for (let i = 1; i <= 18; i++) {
      await create();
      await a.waitForFunction(
        (n) => window.receipts.length === n && window.receipts.at(-1).frame,
        i,
      );
    }
    await b.waitForFunction(() => window.receipts.length === 18);
    assert.equal(streams.length, 2);
    streams[1].destroy();
    await b.waitForSelector("#network");
    await Promise.all([create(), create()]);
    await a.waitForFunction(
      () =>
        window.receipts.length === 20 && window.receipts.every((r) => r.frame),
    );
    const samples = await a.evaluate(() => window.receipts);
    assert.equal(new Set(samples.map((s) => s.id)).size, 20);
    const results = samples.map(
      ({ id, committed, sent, received, frame, visible }) => {
        assert.ok(visible, "visible order " + id);
        const t = starts.get(id);
        return [
          committed - t,
          sent - committed,
          received + offset - sent,
          frame - received,
          frame + offset - t,
        ];
      },
    );
    const table = [
      "submitToCommit",
      "commitToBroadcast",
      "broadcastToReception",
      "receptionToFrame",
      "total",
    ].map((label, i) => [label, ...summary(results.map((r) => r[i]))]);
    console.table(table);
    console.log("Clock alignment ± ms", rtt / 2);
    await b.waitForSelector("#health.up");
    await b.waitForSelector('[data-order="20"]');
    assert.equal(await b.locator("[data-order]").count(), 20);
    assert.equal(await b.evaluate(() => window.receipts.length), 18);
    await b.click('[data-order="20"] [data-act="advance:20:accepted"]');
    await a.waitForSelector('[data-order="20"] .accepted');
    assert.equal(await a.locator("[data-order].unread").count(), 19);
    await a.fill("#query", "QA");
    await a.selectOption("[name=mode]", "pickup");
    await a.click('[data-act="order-detail:20"]');
    await b.click('[data-order="20"] [data-act="advance:20:preparing"]');
    await a.waitForSelector("dialog .preparing");
    assert.equal(await a.inputValue("#query"), "QA");
    assert.equal(await a.inputValue("[name=mode]"), "pickup");
    const receipt = await a.pdf({ format: "A5" });
    assert.ok(receipt.length > 1000);
    assert.deepEqual(errors, []);
    fs.mkdirSync("qa/v26", { recursive: true });
    fs.writeFileSync(
      "qa/v26/latency-" + (app.db.schema ? "pg" : "sqlite") + ".json",
      JSON.stringify({ table, results, rtt }, null, 2),
    );
    console.log(
      "PASS 20 rendered orders in scrollable lanes, concurrent submissions, separate sessions, stream disconnect and recovery, acknowledgment, live dialog, filters, receipt",
    );
  } finally {
    await browser?.close();
    await app.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
