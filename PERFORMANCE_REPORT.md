# V3.0 local performance · 2026-12-29

Baseline is the last runnable local HEAD `1b216bc` in ignored `qa/baseline30`. The conflicted merge could not run. Chrome used isolated local fixtures, the same machine and shared installed dependencies. External HTTPS was blocked in the lab. Results exclude production TLS, database latency, live map tiles and physical Android rendering.

| Metric | Baseline | V3 |
| --- | ---: | ---: |
| Lighthouse mobile performance | 99/100 | 99/100 |
| Lighthouse LCP | 1,911 ms | 1,894 ms |
| Lighthouse CLS | 0.0451 | 0.0451 |
| Lighthouse total blocking time | 32 ms | 60 ms |
| Resource transfer, median | 1,081,277 B | 675,175 B |
| Mobile Chrome LCP, median | 500 ms | 540 ms |
| Chrome observed CLS, median | 0 | 0 |
| Longest captured interaction duration, median | 56 ms | 48 ms |
| First menu | 623.2 ms | 487.6 ms |
| First script execution | 26.079 ms | 17.652 ms |
| First cart | 23.4 ms | 20 ms |
| First map UI | 834.4 ms | 226.1 ms |
| Warm menu | 302 ms | 232.8 ms |
| Warm script execution | 7.866 ms | 9.993 ms |
| Warm cart | 12 ms | 9 ms |
| Warm map UI | 196.2 ms | 184.4 ms |

Transfer size fell 37.6%. The mobile lab met the score, LCP and CLS targets. Script time in the warm sample, observed median LCP and Lighthouse blocking time increased. The small samples cannot establish field percentiles. Field INP and native startup are **NOT TESTED**.

## Method and repeatability

- Use Node 24, Chrome, `npm ci` and `npm run build`. Keep `QP_TEST_PG` unset. For comparison prepare a separate copy of `1b216bc` under `qa/baseline30` with its assets built. The archived baseline and measurement outputs are ignored.
- Install the local benchmark tool with `npm install --prefix qa/v3-tools --no-audit --no-fund --ignore-scripts lighthouse@13`. Run `node test/lighthouse-local.cjs --baseline` and `node test/lighthouse-local.cjs`. Each score above is one successful mobile run. A concurrent build run gave no score. The standalone rerun succeeded. The script fails on missing scores.
- Run `node test/vitals.js` with and without `--baseline`. Three fresh mobile contexts at 390 × 844, service workers blocked, 80 ms latency, 5 Mbps down and 2 Mbps up. LCP samples in ms were 560, 496, 500 and 872, 532, 540. The tap proxy uses the maximum Event Timing entry per visit while adding and opening the cart. Samples were 192, 56, 48 and 96, 48, 48 ms. Transferred bytes sum Resource Timing entries.
- Run `node test/performance.js` in each tree. Report the first visit and median of five warm visits with the same synthetic network. The map timer measures opening the UI. V3 navigates to the delivery step first.
- The V3 20-order admin run measured commit-to-visible median 32.116 ms and p95 71.162 ms, with sound observed 319 ms after click. A stored guest Playwright flow from cart to receipt took 940 ms on SQLite and 1,000 ms on PostgreSQL. Human 10–15 second completion remains unverified.

Changes include small WebP derivatives, deferred content, cached menu preview, separate fresh order retrieval, optimized asset paths, batched catalog reads and reporting indexes. Monitor PostgreSQL writer-lock contention and long reporting windows at production scale.
