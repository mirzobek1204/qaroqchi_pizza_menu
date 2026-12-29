"use strict";
process.env.QP_STRICT_TEST = "1";
const start = require("./fixture"),
  assert = require("node:assert/strict"),
  { chromium } = require("playwright");
async function run() {
  const app = await start(),
    browser = await chromium.launch({
      channel: process.env.QP_BROWSER || "chrome",
    });
  const original = global.fetch;
  try {
    let calls = 0;
    process.env.GOOGLE_ROUTES_SERVER_KEY = "fixture";
    global.fetch = async (url, ...args) => {
      if (!String(url).startsWith("https://routes.googleapis.com/"))
        return original(url, ...args);
      calls++;
      return calls === 1
        ? new Response("", { status: 429 })
        : Response.json({
            routes: [{ distanceMeters: 2460, duration: "220s" }],
          });
    };
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
    });
    p.setDefaultTimeout(6000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route(/^https:/, (r) => r.abort());
    await p.route("**/api/map-config", (r) =>
      r.fulfill({ json: { googleKey: "fake", search: true, reverseV4: true } }),
    );
    let reverse = 0;
    await p.route("**/api/places", (r) => {
      reverse++;
      return r.fulfill({ status: 503, json: {} });
    });
    await p.addInitScript(() => {
      window.positionCallbacks = [];
      window.instances = [];
      Object.defineProperty(navigator, "permissions", {
        value: { query: async () => ({ state: "granted" }) },
      });
      Object.defineProperty(navigator, "geolocation", {
        value: {
          watchPosition(ok, error) {
            positionCallbacks.push({ ok, error });
            return positionCallbacks.length;
          },
          clearWatch() {},
        },
      });
      class LatLng {
        constructor(lat, lng) {
          this.lat = () => lat;
          this.lng = () => lng;
        }
        equals(c) {
          return this.lat() === c.lat() && this.lng() === c.lng();
        }
      }
      class FakeMap {
        constructor(root, options) {
          this.options = options;
          this.type = options.mapTypeId;
          this.events = {};
          this.p = new LatLng(options.center.lat, options.center.lng);
          instances.push(this);
        }
        addListener(name, cb) {
          this.events[name] = cb;
          return { remove() {} };
        }
        getCenter() {
          return this.p;
        }
        getMapTypeId() {
          return this.type;
        }
        setMapTypeId(t) {
          this.type = t;
        }
        setCenter(pos) {
          this.p = pos instanceof LatLng ? pos : new LatLng(pos.lat, pos.lng);
          this.events.center_changed?.();
        }
        setZoom(value) {
          this.zoom = value;
        }
        getZoom() {
          return this.zoom || this.options.zoom;
        }
        unbindAll() {}
      }
      window.google = {
        maps: {
          Map: FakeMap,
          LatLng,
          MapTypeId: { SATELLITE: "satellite", ROADMAP: "roadmap" },
          RenderingType: { RASTER: "raster" },
          Circle: class {
            setCenter() {}
            setMap() {}
          },
          event: {
            trigger() {},
            clearInstanceListeners() {},
            addListenerOnce(m, k, f) {
              f();
            },
          },
        },
      };
    });
    const post = await p.request.post(app.url + "/api/customer/register", {
      data: { given: "Map", family: "Test", phone: "900000000" },
    });
    assert.equal(post.status(), 200);
    await p.goto(app.url);
    const click = (a) =>
      p
        .locator('[data-act="' + a + '"]:visible')
        .first()
        .click();
    await click("add:1");
    await p.click("#mobile .cart");
    await p.click("#checkout .sticky button");
    await click("map-location");
    await p.waitForSelector(".map-modes");
    assert.deepEqual(
      await p.evaluate(() => [
        instances.length,
        instances[0].type,
        editing.lat,
        instances[0].options.center,
      ]),
      [1, "satellite", null, { lat: 41.68721, lng: 60.739834 }],
    );
    await p.evaluate(() => positionCallbacks[0].error({ code: 1 }));
    await click("gps-location");
    await p.click(".map-modes button:last-child");
    await p.evaluate(() => {
      const m = instances[0];
      for (let i = 0; i < 12; i++) {
        m.events.dragstart();
        m.setCenter({ lat: 41.7 + i / 10000, lng: 60.74 });
        m.events.idle();
      }
      positionCallbacks[1].ok({
        coords: { latitude: 40, longitude: 60, accuracy: 5 },
      });
    });
    await p.waitForTimeout(550);
    assert.equal(reverse, 1);
    assert.equal(await p.evaluate(() => editing.lat), 41.7 + 11 / 10000);
    await p.fill('[name="address"]', "Sinov 18");
    for (const width of [320, 360, 390, 430, 768, 1440]) {
      await p.setViewportSize({ width, height: 800 });
      await p.waitForTimeout(100);
      assert.ok(
        await p.evaluate(() => {
          const pin = document
              .querySelector(".center-pin")
              .getBoundingClientRect(),
            rect = document
              .querySelector("#location-map")
              .getBoundingClientRect();
          return (
            Math.abs(pin.bottom - rect.y - rect.height / 2) < 1 &&
            Math.abs(pin.x + pin.width / 2 - rect.x - rect.width / 2) < 1 &&
            instances[0].type === "roadmap"
          );
        }),
        "pin alignment " + width,
      );
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await click("confirm-location");
    await click("map-location");
    await p.waitForSelector(".map-modes");
    assert.deepEqual(
      await p.evaluate(() => [
        instances[1].type,
        instances[1].options.zoom,
        positionCallbacks.length,
      ]),
      ["satellite", 19, 2],
    );
    await p.fill('[name="address"]', "Yangi manzil 25");
    assert.deepEqual(await p.evaluate(() => [editing.lat, editing.lng]), [
      null,
      null,
    ]);
    await click("confirm-location");
    assert.ok(await p.isVisible("#location-map"));
    assert.equal(calls, 0);
    await p.evaluate(() =>
      instances[1].events.click({
        latLng: new google.maps.LatLng(41.691023, 60.745908),
      }),
    );
    await click("confirm-location");
    await p.click("#checkout .sticky button");
    await p.waitForSelector("text=Yo‘l masofasini hisoblab bo‘lmadi.", {
      state: "visible",
    });
    await p.click("#checkout .sticky button");
    await p.waitForSelector(".step-3");
    assert.match(await p.innerText(".bill"), /2,46 km/);
    await p.click("#checkout .sticky button");
    await p.waitForSelector(".ticket");
    assert.equal(calls, 2);
    const [order] = await (await p.request.get(app.url + "/api/orders")).json();
    assert.deepEqual(
      [order.lat, order.lng, order.distance_meters],
      [41.691023, 60.745908, 2460],
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS satellite reopen, modes, GPS denial, delayed GPS, rapid movement, pin alignment, reverse failure, route retry and confirmed destination",
    );
  } finally {
    global.fetch = original;
    await browser.close();
    await app.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
