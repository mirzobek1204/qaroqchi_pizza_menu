"use strict";
if (process.env.NODE_ENV !== "test" && process.env.QP_ISOLATED !== "1")
  require("dotenv").config();
const express = require("express");
const path = require("node:path");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const auth = require("./services/auth");
const orders = require("./services/orders");
const settings = require("./services/settings");
const catalog = require("./services/catalog");
const telegram = require("./services/telegram");
const customer = require("./services/customer");
const sms = require("./services/sms");
const { db, pg, tx } = require("./db");
if (!pg) require("./migrate")();
const app = express(),
  prod = process.env.NODE_ENV === "production";
const legacyFixture =
  process.env.NODE_ENV === "test" && process.env.QP_LEGACY_FIXTURE === "1";
const yandexAssets =
  "https://yastatic.net/s3/front-maps-static/maps-front-jsapi-3/";
app.disable("x-powered-by");
// Only enable this behind a single trusted ingress that sets X-Forwarded-For.
if (prod && process.env.TRUST_PROXY_HOPS === "1") app.set("trust proxy", 1);
if (
  prod &&
  (!process.env.SESSION_SECRET ||
    process.env.SESSION_SECRET.length < 32 ||
    process.env.SESSION_SECRET.startsWith("bu-yerga-"))
)
  throw Error("SESSION_SECRET sozlanmagan");
app.use(
  helmet({
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    contentSecurityPolicy: {
      directives: {
        "worker-src": ["'self'", "blob:"],
        "script-src": [
          "'self'",
          "https://api-maps.yandex.ru",
          yandexAssets,
          "https://maps.googleapis.com",
          "https://maps.gstatic.com",
        ],
        "style-src": [
          "'self'",
          "'unsafe-inline'",
          yandexAssets,
          "https://maps.googleapis.com",
          "https://maps.gstatic.com",
          "https://*.googleapis.com",
        ],
        "connect-src": [
          "'self'",
          "https://api-maps.yandex.ru",
          "https://*.yandex.ru",
          "https://*.yandex.com",
          "https://*.yandex.net",
          "https://tile.openstreetmap.org",
          "https://maps.googleapis.com",
          "https://*.googleapis.com",
          "https://*.gstatic.com",
          "https://*.google.com",
        ],
        "img-src": [
          "'self'",
          "data:",
          "blob:",
          "https://*.googleapis.com",
          "https://*.gstatic.com",
          "https://*.google.com",
          "https://*.googleusercontent.com",
          "https://images.unsplash.com",
          "https://*.yandex.ru",
          "https://*.yandex.com",
          "https://*.yandex.net",
          "https://tile.openstreetmap.org",
        ],
        "font-src": ["'self'", "data:", "https://fonts.gstatic.com"],
        "frame-src": ["'self'", "https://www.google.com"],
        "frame-ancestors": ["'none'"],
        "upgrade-insecure-requests": prod ? [] : null,
      },
    },
  }),
);
app.get("/audio/new-order.mp3", (req, res, next) => {
  const file = path.join(__dirname, "../audio/new-order.mp3");
  if (require("node:fs").existsSync(file)) return res.sendFile(file);
  if (
    require("node:fs").existsSync(
      path.resolve(__dirname, "../public/audio/new-order.mp3"),
    )
  )
    return next();
  res.status(204).end();
});
app.get("/healthz", async (req, res) => {
  try {
    await db.prepare("SELECT 1 FROM settings LIMIT 1").get();
    res.set("X-Qaroqchi-Version", require("../package.json").version);
    if (/^[0-9a-f]{40}$/.test(process.env.RENDER_GIT_COMMIT || ""))
      res.set("X-Qaroqchi-Revision", process.env.RENDER_GIT_COMMIT);
    res.json({ ok: true });
  } catch {
    res.status(503).json({ ok: false });
  }
});
if (pg)
  app.get("/uploads/:name", async (req, res, next) => {
    try {
      if (!/^[a-f0-9-]{36}\.webp$/.test(req.params.name))
        return res.sendStatus(404);
      const row = await db
        .prepare("SELECT content FROM media WHERE name=?")
        .get(req.params.name);
      if (!row) return res.sendStatus(404);
      res
        .set("Cache-Control", "public, max-age=2592000, immutable")
        .type("webp")
        .send(row.content);
    } catch (e) {
      next(e);
    }
  });
else
  app.use(
    "/uploads",
    express.static(catalog.uploads, {
      index: false,
      immutable: true,
      maxAge: "30d",
    }),
  );
// Keep authenticated data, uploads and live streams outside static compression.
const compress = require("compression")({ threshold: 1024 });
app.use((req, res, next) =>
  req.path === "/api/menu" ||
  (/[.](?:js|css|svg)$/.test(req.path) && !req.path.startsWith("/api/")) ||
  ["/", "/admin"].includes(req.path)
    ? compress(req, res, next)
    : next(),
);
// Seed the very first paint with the public menu only. Never delay the shell on Neon.
const storefront = require("node:fs").readFileSync(
  path.resolve(__dirname, "../public/index.html"),
  "utf8",
);
let preview = "";
let expires = 0;
function rememberMenu(data) {
  const at = Date.now();
  preview = JSON.stringify({ at, data: { ...data, campaigns: [] } }).replaceAll(
    "<",
    "\\u003c",
  );
  expires = at + 60000;
}
app.get("/", (req, res) => {
  const seed = legacyFixture && Date.now() < expires ? preview : "";
  res
    .set("Cache-Control", "no-cache")
    .type("html")
    .send(
      seed
        ? storefront.replace(
            "<!--qp-preview-->",
            () =>
              '<script type="application/json" id="qp-preview">' +
              seed +
              "</script>",
          )
        : storefront,
    );
});
app.locals.rememberMenu = rememberMenu;
app.get("/admin", (req, res) =>
  res.sendFile(path.resolve(__dirname, "../admin/index.html")),
);
app.use("/admin", express.static(path.resolve(__dirname, "../admin")));
app.use(
  express.static(path.resolve(__dirname, "../public"), {
    setHeaders(res, file) {
      if (/\.(woff2|webp|svg)$/.test(file) || /leaflet\.(js|css)$/.test(file))
        res.setHeader(
          "Cache-Control",
          "public, max-age=86400, stale-while-revalidate=604800",
        );
    },
  }),
);
const limit = (n, ms = 60000) =>
  rateLimit({
    limit: n,
    windowMs: ms,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Biroz kutib qayta urinib ko‘ring" },
  });
app.use(
  "/api",
  limit(900),
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.set("X-Server-Time", String(Date.now()));
    if (req.method !== "GET") {
      const origin = req.get("origin");
      settings.check(
        !origin ||
          (URL.parse(origin)?.host === req.get("host") &&
            URL.parse(origin)?.protocol ===
              (prod ? "https:" : req.protocol + ":")),
        "Ruxsat yo‘q",
        403,
      );
      settings.check(
        req.is(["application/json", "image/jpeg", "image/png", "image/webp"]),
        "Noto‘g‘ri so‘rov",
        415,
      );
    }
    next();
  },
  express.json({ limit: "100kb" }),
  (req, res, next) => {
    if (req.is("application/json"))
      settings.check(
        req.body && typeof req.body === "object" && !Array.isArray(req.body),
      );
    next();
  },
);
const places = require("./services/places");
app.post("/api/places", limit(90), async (req, res, next) => {
  const controller = new AbortController();
  res.once("close", () => controller.abort());
  try {
    if (!legacyFixture)
      settings.check(await customer.current(req), "Profilga kiring", 401);
    res
      .set("Cache-Control", "no-store")
      .json(await places.lookup(req.body, controller.signal));
  } catch (err) {
    next(err);
  }
});
app.get("/api/map-config", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({
    key: process.env.YANDEX_MAPS_KEY || "",
    ...places.config(),
  });
});
const { stream, notify, stamp, listen, revoke } = require("./services/events");
const { record, history } = require("./services/activity");
const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
app.post(
  "/api/customer/register",
  limit(12),
  wrap(async (req, res) => {
    const legacy = auth.read(req, "qp_guest");
    await customer.register(req, res, legacy ? auth.hash(legacy) : null);
    notify("customers");
  }),
);
app.post(
  "/api/customer/recovery",
  limit(6),
  wrap(auth.guest),
  wrap(customer.recovery),
);
if (!legacyFixture) {
  app.use(["/api/customer/request-code", "/api/customer/verify"], (req, res) =>
    res.status(404).json({ error: "SMS orqali kirish o‘chirilgan" }),
  );
  app.use(
    ["/api/menu", "/api/orders", "/api/promo", "/api/events", "/api/delivery"],
    wrap(async (req, res, next) => {
      const account = await customer.attach(req);
      settings.check(account, "Avval ro‘yxatdan o‘ting", 401);
      res.set("Cache-Control", "private, no-store");
      next();
    }),
  );
}
const quoteSession = (req) =>
  auth.hash(auth.read(req, "qp_customer") || req.owner);
app.post(
  "/api/delivery/quote",
  limit(24),
  wrap(auth.guest),
  wrap(async (req, res) =>
    res
      .set("Cache-Control", "no-store")
      .json(
        await orders.deliveryQuote(req.body, req.customerId, quoteSession(req)),
      ),
  ),
);
app.use("/api/menu", wrap(auth.guest), require("./routes/menu"));
app.post(
  "/api/promo/quote",
  limit(60),
  wrap(auth.guest),
  wrap(async (req, res) =>
    res.json(await orders.quote(req.body, req.customerId)),
  ),
);
app.use("/api/promo", wrap(auth.guest), require("./routes/promo"));
app.get(
  "/api/events",
  wrap(auth.guest),
  (req, res, next) => {
    settings.check(
      req.customerId || auth.read(req, "qp_guest"),
      "Avval menyuni oching",
      401,
    );
    next();
  },
  stream(false),
);
app.get(
  "/api/wallet",
  wrap(auth.guest),
  wrap(async (req, res) => {
    settings.check(req.customerId, "Profilga kiring", 401);
    res.json(await require("./services/business").wallet(req.customerId));
  }),
);
app.get(
  "/api/orders",
  wrap(auth.guest),
  wrap(async (req, res) => res.json(await orders.orders(req.owner))),
);
// Resolve an ambiguous network failure without accepting an order a second time.
app.post(
  "/api/orders/receipt",
  limit(30),
  wrap(auth.guest),
  wrap(async (req, res) => {
    const key = req.body?.key;
    settings.check(
      typeof key === "string" && /^[a-zA-Z0-9-]{20,80}$/.test(key),
    );
    const receipt = await db
      .prepare("SELECT id FROM orders WHERE owner=? AND request_key=?")
      .get(req.owner, key);
    res
      .set("Cache-Control", "private, no-store")
      .json({ id: receipt?.id ?? null });
  }),
);
app.post(
  "/api/orders",
  limit(20),
  wrap(auth.guest),
  wrap(async (req, res) => {
    settings.check(
      auth.read(req, "qp_guest"),
      "Cookie fayllarini yoqing va sahifani yangilang",
    );
    const result = await orders.create(
      req.owner,
      req.body,
      req.customerId,
      quoteSession(req),
    );
    if (!result.repeat) {
      notify("order", result.id, req.owner, stamp());
      if (req.body.promo) notify("menu");
    }
    res.status(result.repeat ? 200 : 201).json(result);
    if (!result.repeat) {
      if (process.env.TELEGRAM_BOT_TOKEN)
        void telegram(
          (await orders.orders(req.owner, { id: result.id })).find(
            (o) => o.id === result.id,
          ),
        );
    }
  }),
);
app.post(
  "/api/orders/:id/review",
  wrap(auth.guest),
  wrap(async (req, res) => {
    await orders.review(+req.params.id, req.owner, req.body);
    res.json({ ok: true });
    notify("review", +req.params.id, req.owner);
  }),
);
app.post(
  "/api/orders/:id/cancel",
  wrap(auth.guest),
  wrap(async (req, res) => {
    notify(
      "order",
      +req.params.id,
      await orders.transition(
        +req.params.id,
        { status: "cancelled" },
        req.owner,
      ),
    );
    notify("menu");
    res.json({ ok: true });
  }),
);
app.post(
  "/api/customer/request-code",
  limit(5, 60000),
  wrap(auth.guest),
  wrap(async (req, res) => {
    if (process.env.SMS_LIVE_ENABLED === "1") {
      settings.check(
        req.body.confirmSend === true &&
          !!auth.read(req, "qp_guest") &&
          !!req.get("origin"),
        "SMS yuborishni tasdiqlang",
        400,
      );
      if (!prod)
        settings.check(
          ["localhost", "127.0.0.1", "[::1]"].includes(
            new URL(req.get("origin")).hostname,
          ),
          "Ruxsat yo‘q",
          403,
        );
    }
    res.json(await customer.requestCode(req, res, sms.send));
  }),
);
app.post(
  "/api/customer/verify",
  limit(10, 60000),
  wrap(auth.guest),
  wrap(async (req, res) => {
    res.json(await customer.verify(req, res));
    notify("customers");
  }),
);
app.get(
  "/api/customer/me",
  // The parallel menu request owns the first guest cookie.
  wrap(async (req, res, next) => {
    await customer.attach(req);
    next();
  }),
  wrap(async (req, res) =>
    res.json({
      registrationRequired: !legacyFixture,
      canImportOrders:
        !legacyFixture && !req.customer && !!auth.read(req, "qp_guest"),
      otpRules: customer.otpRules,
      customer: req.customer ? await customer.profile(req.customer) : null,
      ...(process.env.DEMO === "1" &&
        process.env.SMS_PROVIDER === "devsms" &&
        process.env.SMS_LIVE_ENABLED === "1" && {
          manualSms: {
            available: !(await db
              .prepare("SELECT 1 FROM sms_reservations LIMIT 1")
              .get()),
          },
        }),
    }),
  ),
);
app.post("/api/customer/logout", wrap(auth.guest), wrap(customer.logout));
app.post(
  "/api/customer/profile",
  wrap(auth.guest),
  wrap(async (req, res) => {
    settings.check(req.customer, "Profilga kiring", 401);
    res.json({
      ok: true,
      customer: await customer.update(req.customer, req.body),
    });
    if (req.body.name) notify("customers");
  }),
);
app.post("/api/admin/login", limit(10, 600000), wrap(auth.login));
app.use("/api/admin", wrap(auth.guard));
app.post("/api/admin/password", limit(6, 600000), wrap(auth.changePassword));
require("./routes/management")(app, wrap, limit);
require("./routes/business")(app, wrap, limit);
app.post(
  "/api/admin/logout",
  (req, res, next) => {
    revoke(req);
    next();
  },
  wrap(auth.logout),
);
app.get("/api/admin/events", stream(true));
app.get(
  "/api/admin/orders",
  wrap(async (req, res) => {
    const { page, customer, from, to, status, q, mode, feed } = req.query;
    res.json(
      await orders.orders(null, {
        page:
          page === undefined
            ? undefined
            : settings.int(Number(page), 1, 1000000),
        customer:
          customer === undefined
            ? undefined
            : settings.int(Number(customer), 1),
        from,
        to,
        status,
        q,
        mode,
        payment: req.query.payment,
        feed: feed === "1",
      }),
    );
  }),
);
app.get(
  "/api/admin/orders/:id",
  wrap(async (req, res) => {
    const [order] = await orders.orders(null, {
      id: settings.int(Number(req.params.id), 1),
    });
    settings.check(order, "Topilmadi", 404);
    res.json(order);
  }),
);
app.post(
  "/api/admin/orders/:id/estimate",
  wrap(async (req, res) => {
    const id = settings.int(+req.params.id, 1);
    const prep = settings.int(req.body.prep, 1, 360),
      travel = settings.int(req.body.travel, 0, 360);
    const owner = await tx(async () => {
      const row = await db
        .prepare("SELECT owner,mode,status FROM orders WHERE id=?")
        .get(id);
      settings.check(
        row && !["done", "cancelled"].includes(row.status),
        "Faol buyurtmani tanlang",
        409,
      );
      await db
        .prepare("UPDATE orders SET prep_minutes=?,travel_minutes=? WHERE id=?")
        .run(prep, row.mode === "pickup" ? null : travel, id);
      await record("estimate", id, req.adminId, { prep, travel });
      return row.owner;
    });
    notify("order", id, owner);
    res.json({ ok: true });
  }),
);
app.post(
  "/api/admin/orders/:id/seen",
  wrap(async (req, res) => {
    const id = settings.int(Number(req.params.id), 1);
    const changed = await tx(async () => {
      const order = await db
        .prepare("SELECT id,status FROM orders WHERE id=?")
        .get(id);
      settings.check(order, "Topilmadi", 404);
      if (
        order.status !== "new" ||
        (await db
          .prepare(
            "SELECT 1 FROM activity WHERE subject=? AND action='order_seen' LIMIT 1",
          )
          .get(id))
      )
        return false;
      await record("order_seen", id, req.adminId);
      return true;
    });
    if (changed) notify("order_seen", id);
    res.json({ ok: true });
  }),
);
app.get(
  "/api/admin/reviews",
  wrap(async (req, res) =>
    res.json(await require("./services/reports").reviews(req.query)),
  ),
);
app.get(
  "/api/admin/activity",
  wrap(async (req, res) => res.json(await history())),
);
app.get(
  "/api/admin/analytics",
  wrap(async (req, res) =>
    res.json(await require("./services/reports").analytics(req.query)),
  ),
);
app.get(
  "/api/admin/report.xlsx",
  limit(15),
  wrap(async (req, res) => {
    const file = await require("./services/reports").excel(req.query);
    await record("export", null, req.adminId);
    res.attachment("Qaroqchi-Pizza.xlsx").send(file);
  }),
);
app.post(
  "/api/admin/orders/:id",
  wrap(async (req, res) => {
    notify(
      "order",
      +req.params.id,
      await orders.transition(+req.params.id, req.body, null, req.adminId),
    );
    if (["cancelled", "refund"].includes(req.body.status)) notify("menu");
    res.json({ ok: true });
  }),
);
app.get(
  "/api/admin/catalog",
  wrap(async (req, res) => res.json(await catalog.catalog())),
);
app.post(
  "/api/admin/customers/:id/revoke",
  wrap(async (req, res) => {
    await tx(async () => {
      await db
        .prepare("DELETE FROM customer_sessions WHERE customer_id=?")
        .run(settings.int(+req.params.id, 1));
      await record("revoke", +req.params.id, req.adminId);
    });
    notify("customers");
    res.json({ ok: true });
  }),
);
app.get(
  "/api/admin/redemptions/:id",
  wrap(async (req, res) =>
    res.json(
      await db
        .prepare(
          "SELECT r.amount,r.created_at,o.order_number,o.status,o.total,o.mode FROM promo_redemptions r JOIN orders o ON o.id=r.order_id WHERE r.promo_id=? ORDER BY r.id DESC",
        )
        .all(settings.int(+req.params.id, 1)),
    ),
  ),
);
app.get("/api/admin/menu-qr.svg", require("./services/qr"));
app.get(
  "/api/admin/customers",
  wrap(async (req, res) => res.json(await customer.list(req.query))),
);
app.post(
  "/api/admin/upload",
  limit(25),
  express.raw({
    type: ["image/jpeg", "image/png", "image/webp"],
    limit: "6mb",
  }),
  wrap(catalog.upload),
);
app.post(
  "/api/admin/catalog",
  wrap(async (req, res) => {
    await catalog.modify(req.body, req.adminId);
    notify("menu");
    res.json({ ok: true });
  }),
);
app.post(
  "/api/admin/settings",
  wrap(async (req, res) => {
    await tx(async () => {
      await settings.save(req.body);
      await record("settings", null, req.adminId);
    });
    notify("menu");
    res.json({ ok: true });
  }),
);
app.use("/api", (req, res) => res.status(404).json({ error: "Topilmadi" }));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status || 500;
  if (req.path === "/api/admin/login")
    console.warn("Admin login rejected", status);
  if (status >= 500)
    console.error(
      JSON.stringify({
        event: "request_failed",
        status,
        method: req.method,
        code: err.code || err.name,
      }),
    );
  res.status(status).json({
    ...(err.safe && err.code === "ACTIVE_ORDER"
      ? { code: "ACTIVE_ORDER", activeOrderId: err.activeOrderId }
      : {}),
    error: err.safe
      ? err.message
      : status === 413
        ? "Fayl juda katta"
        : status === 400
          ? "So‘rov xato"
          : "Serverda xato yuz berdi",
  });
});
if (
  require.main === module ||
  require.main?.filename === path.join(__dirname, "preview.js")
) {
  const port = Number(process.env.PORT) || 3000;
  const host =
    prod && process.env.BIND_HOST === "0.0.0.0" ? "0.0.0.0" : "127.0.0.1";
  const ready = pg
    ? require("./release-v27").prepare(db)
    : process.env.QP_ISOLATED === "1"
      ? auth.syncLocalAdmin()
      : Promise.resolve();
  ready
    .then(() => {
      void require("./services/menu")
        .buildMenu()
        .then(rememberMenu)
        .catch(() => {});
      return listen();
    })
    .then(() =>
      app.listen(port, host, () =>
        console.log("Qaroqchi Pizza http://" + host + ":" + port),
      ),
    )
    .catch(async (e) => {
      console.error("Database startup failed", e.code || e.name);
      await db.close();
      process.exitCode = 1;
    });
}
module.exports = app;
