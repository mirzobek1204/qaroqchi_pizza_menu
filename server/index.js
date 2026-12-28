"use strict";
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
require("./migrate")();
const app = express(),
  prod = process.env.NODE_ENV === "production";
app.disable("x-powered-by");
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "img-src": ["'self'", "https://images.unsplash.com"],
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
app.get("/healthz", (req, res) => res.json({ ok: true }));
app.use(
  "/uploads",
  express.static(catalog.uploads, {
    index: false,
    immutable: true,
    maxAge: "30d",
  }),
);
app.get("/admin", (req, res) =>
  res.sendFile(path.resolve(__dirname, "../admin/index.html")),
);
app.use("/admin", express.static(path.resolve(__dirname, "../admin")));
app.use(express.static(path.resolve(__dirname, "../public")));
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
    if (req.method !== "GET") {
      const origin = req.get("origin");
      settings.check(
        !origin || new URL(origin).host === req.get("host"),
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
);
const streams = new Set();
function stream(admin) {
  return (req, res) => {
    res.set({ "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
    res.write("retry: 2500\ndata: sync\n\n");
    const client = { res, admin, owner: req.owner };
    streams.add(client);
    const timer = setInterval(() => {
      if (admin && !auth.valid(req)) return res.end();
      res.write(": ping\n\n");
    }, 15000);
    res.on("close", () => {
      streams.delete(client);
      clearInterval(timer);
    });
  };
}
function notify(owner) {
  for (const s of streams)
    if (!owner || s.admin || s.owner === owner)
      s.res.write("data: " + (owner ? "orders" : "menu") + "\n\n");
}
const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res)).catch(next);
app.use("/api/menu", auth.guest, require("./routes/menu"));
app.use("/api/promo", require("./routes/promo"));
app.get("/api/events", auth.guest, stream(false));
app.get("/api/orders", auth.guest, (req, res) =>
  res.json(orders.orders(req.owner)),
);
app.post("/api/orders", limit(20), auth.guest, (req, res) => {
  settings.check(
    auth.read(req, "qp_guest"),
    "Cookie fayllarini yoqing va sahifani yangilang",
  );
  const result = orders.create(req.owner, req.body);
  res.status(result.repeat ? 200 : 201).json(result);
  if (!result.repeat) {
    notify(req.owner);
    if (process.env.TELEGRAM_BOT_TOKEN)
      void telegram(orders.orders(req.owner).find((o) => o.id === result.id));
  }
});
app.post("/api/orders/:id/cancel", auth.guest, (req, res) => {
  notify(orders.transition(+req.params.id, { status: "cancelled" }, req.owner));
  res.json({ ok: true });
});
app.post("/api/admin/login", limit(10, 600000), wrap(auth.login));
app.use("/api/admin", auth.guard);
app.post("/api/admin/logout", auth.logout);
app.get("/api/admin/events", stream(true));
app.get("/api/admin/orders", (req, res) => res.json(orders.orders()));
app.post("/api/admin/orders/:id", (req, res) => {
  notify(orders.transition(+req.params.id, req.body));
  res.json({ ok: true });
});
app.get("/api/admin/catalog", (req, res) => res.json(catalog.catalog()));
app.post(
  "/api/admin/upload",
  limit(25),
  express.raw({
    type: ["image/jpeg", "image/png", "image/webp"],
    limit: "6mb",
  }),
  wrap(catalog.upload),
);
app.post("/api/admin/catalog", (req, res) => {
  catalog.modify(req.body);
  notify();
  res.json({ ok: true });
});
app.post("/api/admin/settings", (req, res) => {
  settings.save(req.body);
  notify();
  res.json({ ok: true });
});
app.use("/api", (req, res) => res.status(404).json({ error: "Topilmadi" }));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status || 500;
  if (status >= 500) console.error("Server xatosi", err.code || err.name);
  res.status(status).json({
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
  app.listen(port, "127.0.0.1", () =>
    console.log("Qaroqchi Pizza http://127.0.0.1:" + port),
  );
}
module.exports = app;
