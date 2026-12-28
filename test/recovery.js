const { chromium } = require("playwright");
const start = require("./fixture");
const assert = require("node:assert/strict");
async function run() {
  const { url, credentials, close } = await start();
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.QP_BROWSER || "chrome",
    });
    const admin = await browser.newContext();
    await admin.request.post(url + "/api/admin/login", { data: credentials });
    const p = await admin.newPage();
    p.setDefaultTimeout(5500);
    await p.route("**/api/admin/events", (route) => route.abort());
    await p.addInitScript(() => {
      const resume = AudioContext.prototype.resume;
      let once = true;
      AudioContext.prototype.resume = function () {
        if (once) {
          once = false;
          return this.suspend().then(() => {
            throw new Error("blocked");
          });
        }
        return resume.call(this);
      };
    });
    await p.goto(url + "/admin", { waitUntil: "domcontentloaded" });
    console.log("Loaded");
    await p.locator('#tools [data-act="enable"]').click();
    await p.locator("#warning button").waitFor({ timeout: 4000 });
    console.log("Retry");
    await p.locator("#warning button").click();
    await p
      .locator("#warning button")
      .waitFor({ state: "hidden", timeout: 4000 });
    await p.locator('#tools [data-act="sound"]').click();
    await p.locator("input[type=range]").evaluate((el) => {
      el.value = 45;
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await p.locator('[data-act="mute"]').click();
    assert.equal(
      await p.evaluate(() => localStorage.getItem("qaroqchi-mute")),
      "true",
    );
    assert.equal(
      await p.evaluate(() => localStorage.getItem("qaroqchi-volume")),
      "45",
    );
    await p.locator('[data-act="close"]').click();
    console.log("Checking polling");
    const customer = await browser.newContext();
    await customer.request.get(url + "/api/menu");
    const data = {
      key: crypto.randomUUID(),
      name: "Sinov",
      phone: "+998900000000",
      mode: "pickup",
      items: [{ id: 1, sizeId: 1, price: 45000, qty: 1 }],
      total: 45000,
      payment: "naqd",
    };
    const time = Date.now();
    assert.equal(
      (await customer.request.post(url + "/api/orders", { data })).status(),
      201,
    );
    await p.locator("#pending button").first().waitFor({ timeout: 16000 });
    console.log(
      "PASS · blocked audio, retry, mute, volume, polling fallback (ms)",
      Date.now() - time,
    );
  } finally {
    await browser?.close();
    await close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
