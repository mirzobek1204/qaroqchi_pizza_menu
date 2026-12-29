const start = require(
  process.argv.includes("--baseline")
    ? "../qa/baseline30/test/fixture"
    : "./fixture",
);
(async () => {
  const { default: lighthouse } =
    await import("../qa/v3-tools/node_modules/lighthouse/core/index.js");
  const { chromium } = require("playwright");
  const app = await start();
  const port = 46465;
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--remote-debugging-port=" + port],
  });
  try {
    const { lhr } = await lighthouse(app.url, {
      port,
      onlyCategories: ["performance"],
      logLevel: "silent",
      blockedUrlPatterns: ["https://*"],
    });
    if (lhr.categories.performance.score == null) {
      console.error(
        "No performance score",
        lhr.runtimeError?.code,
        lhr.runWarnings,
      );
      process.exitCode = 1;
    }
    console.log(
      "LH mobile",
      lhr.categories.performance.score,
      ...[
        "largest-contentful-paint",
        "cumulative-layout-shift",
        "total-blocking-time",
      ].map((k) => [k, lhr.audits[k].numericValue]),
    );
  } finally {
    await browser.close();
    await app.close();
  }
})();
