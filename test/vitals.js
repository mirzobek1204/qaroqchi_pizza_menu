"use strict";
// Local mobile lab sample, not field INP.
process.env.QP_TEST_PG = "0";
const start = require(
  process.argv.includes("--baseline")
    ? "../qa/baseline30/test/fixture"
    : "./fixture",
);
const { chromium } = require("playwright");
(async () => {
  const app = await start(),
    browser = await chromium.launch({ channel: "chrome" });
  try {
    for (let n = 0; n < 3; n++) {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        serviceWorkers: "block",
        isMobile: true,
        hasTouch: true,
      });
      const c = await page.context().newCDPSession(page);
      await c.send("Network.enable");
      await c.send("Network.setBlockedURLs", { urls: ["https://*"] });
      await c.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 80,
        downloadThroughput: 625000,
        uploadThroughput: 250000,
      });
      await page.addInitScript(() => {
        localStorage.setItem("qaroqchi-welcomed", "true");
        window.stats = { cls: 0, lcp: 0, interaction: 0 };
        for (const type of [
          "largest-contentful-paint",
          "layout-shift",
          "event",
        ]) {
          new PerformanceObserver((entries) => {
            for (const entry of entries.getEntries()) {
              if (type === "largest-contentful-paint")
                stats.lcp = entry.startTime;
              if (type === "layout-shift" && !entry.hadRecentInput)
                stats.cls += entry.value;
              if (type === "event" && entry.interactionId)
                stats.interaction = Math.max(stats.interaction, entry.duration);
            }
          }).observe({ type, buffered: true, durationThreshold: 16 });
        }
      });
      await page.goto(app.url);
      await page.waitForSelector(".card");
      await page.waitForTimeout(1700);
      await page.tap('[data-act="add:1"]');
      await page.tap("#mobile .cart");
      await page.waitForSelector("#checkout");
      await page.waitForTimeout(400);
      console.log(
        await page.evaluate(() => ({
          ...stats,
          bytes: performance
            .getEntriesByType("resource")
            .reduce((n, r) => n + r.transferSize, 0),
        })),
      );
      await page.close();
    }
  } finally {
    await browser.close();
    await app.close();
  }
})();
