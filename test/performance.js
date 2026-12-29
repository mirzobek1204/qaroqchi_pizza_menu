const start = require("./fixture"),
  { chromium } = require("playwright");
(async () => {
  const app = await start(),
    browser = await chromium.launch({ channel: "chrome" });
  try {
    const samples = [];
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
      reducedMotion: "reduce",
    });

    p.setDefaultTimeout(6000);
    const c = await p.context().newCDPSession(p);
    await c.send("Performance.enable");
    await c.send("Network.enable");
    await c.send("Network.setBlockedURLs", { urls: ["https://*"] });
    // A local origin with 80 ms latency, 5 Mbps down and 2 Mbps up.
    if (!process.env.QP_UNTHROTTLED)
      await c.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 80,
        downloadThroughput: 625000,
        uploadThroughput: 250000,
      });

    const js = async () =>
      (await c.send("Performance.getMetrics")).metrics.find(
        (x) => x.name === "ScriptDuration",
      ).value * 1000;
    await p.addInitScript(() =>
      localStorage.setItem("qaroqchi-welcomed", "true"),
    );
    for (let i = 0; i < 6; i++) {
      const t = await js();
      await p.goto(app.url, { waitUntil: "commit" });
      const result = await p.evaluate(
        () =>
          new Promise((res) => {
            function f() {
              if (document.querySelector(".card"))
                return res(performance.now());
              requestAnimationFrame(f);
            }
            f();
          }),
      );
      const exec = (await js()) - t;
      if (!i) await p.click('[data-act="add:1"]');
      const click = (selector, target) =>
        p.evaluate(
          ([s, a]) =>
            new Promise((res) => {
              let t = performance.now();
              document.querySelector(s).click();
              function f() {
                if (document.querySelector(a))
                  return requestAnimationFrame(() =>
                    res(performance.now() - t),
                  );
                if (performance.now() - t > 3000) return res(-1);
                requestAnimationFrame(f);
              }
              f();
            }),
          [selector, target],
        );
      await p.waitForTimeout(850);
      const cart = await click("#mobile .cart", "#checkout");
      await click("#checkout .sticky button", ".recipient");
      const map = await click(
        '[data-act="map-location"]',
        ".leaflet-container,.map-fallback,.simulation",
      );
      samples.push({
        menu: result,
        exec,
        cart,
        map,
        resources: await p.evaluate(() =>
          performance
            .getEntriesByType("resource")
            .filter((r) => r.name.includes("/api/") || r.name.endsWith(".js"))
            .map((r) => [
              r.name.split("/").at(-1),
              Math.round(r.duration),
              r.transferSize,
            ]),
        ),
      });
    }
    const median = (a) => a.sort((a, b) => a - b)[2];
    const warm = samples.slice(1);
    console.log({
      version: require("../package.json").version,
      first: samples[0],
      warm: Object.fromEntries(
        ["menu", "exec", "cart", "map"].map((k) => [
          k,
          median(warm.map((s) => s[k])),
        ]),
      ),
      waterfall: warm[2].resources,
    });
    require("fs").writeFileSync(
      process.env.QP_UNTHROTTLED
        ? "qa/performance-local.json"
        : "qa/performance-mobile.json",
      JSON.stringify(samples, null, 2),
    );
  } finally {
    await browser.close();
    await app.close();
  }
})();
