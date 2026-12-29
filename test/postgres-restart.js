"use strict";
// Opt-in only. The production-mode children use a disposable schema and never send SMS.
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
if (process.env.QP_TEST_PG !== "1")
  throw Error("Set QP_TEST_PG=1 for isolated Neon checks");
process.env.QP_STRICT_TEST = "1";
const start = require("./fixture");
const { open } = require("../server/postgres");
const { migrate, snapshot, verify } = require("../server/pg-migrate");
const { dump, read } = require("../server/pg-tools");
async function checkServer(schema, credentials, cookie, photo, bytes) {
  const port = await freePort();
  const url = "http://127.0.0.1:" + port;
  const child = spawn(process.execPath, ["server/index.js"], {
    windowsHide: true,
    env: {
      ...process.env,
      PORT: String(port),
      PG_SCHEMA: schema,
      BIND_HOST: "127.0.0.1",
      NODE_ENV: "production",
      TRUST_PROXY_HOPS: "1",
      SMS_PROVIDER: "devsms",
      SMS_LIVE_ENABLED: "0",
    },
    stdio: ["ignore", "pipe", "ignore"],
  });
  try {
    await Promise.race([
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error("Startup timeout")), 30000);
        timer.unref();
        child.stdout.on("data", (b) => {
          if (b.toString().includes("Qaroqchi Pizza http://")) {
            clearTimeout(timer);
            resolve();
          }
        });
      }),
      once(child, "exit").then(() => {
        throw Error("Server exited early");
      }),
    ]);
    assert.equal((await fetch(url + "/healthz")).status, 200);
    assert.equal((await fetch(url + "/api/admin/orders")).status, 401);
    const logged = await fetch(url + "/api/admin/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: url.replace("http:", "https:"),
      },
      body: JSON.stringify(credentials),
    });
    assert.equal(logged.status, 200);
    const auth = logged.headers.get("set-cookie");
    assert.ok(
      auth.includes("Secure") &&
        auth.includes("HttpOnly") &&
        auth.includes("SameSite=Strict"),
    );
    const orders = await fetch(url + "/api/admin/orders", {
      headers: { cookie: auth.split(";")[0] },
    });
    assert.equal((await orders.json()).length, 1);
    const me = await fetch(url + "/api/customer/me", { headers: { cookie } });
    const profile = await me.json();
    assert.equal(profile.registrationRequired, true);
    assert.equal(profile.customer.name, "Fixture Restart");
    assert.equal(profile.customer.verified, false);
    assert.equal((await fetch(url + "/api/menu")).status, 401);
    const history = await fetch(url + "/api/orders", { headers: { cookie } });
    assert.equal((await history.json()).length, 1);
    const img = await fetch(url + photo);
    assert.equal(img.status, 200);
    assert.ok(bytes.equals(Buffer.from(await img.arrayBuffer())));
  } finally {
    if (child.exitCode === null) {
      const done = once(child, "exit");
      child.kill();
      await done;
    }
  }
}
async function freePort() {
  const srv = require("node:net").createServer().listen(0, "127.0.0.1");
  await once(srv, "listening");
  const port = srv.address().port;
  await new Promise((resolve) => srv.close(resolve));
  return port;
}
async function main() {
  const app = await start();
  const { db, url, credentials } = app;
  const restored = open("qaroqchi_qa_" + randomUUID().replaceAll("-", "")).db;
  let created = false;
  try {
    const post = (route, body, cookie = "") =>
      fetch(url + "/api/" + route, {
        method: "POST",
        headers: { origin: url, cookie, "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    const phone = "+998900001329";
    const registered = await post("customer/register", {
      phone,
      given: "Fixture",
      family: "Restart",
    });
    assert.equal(registered.status, 200);
    const cookie = registered.headers.get("set-cookie").split(";")[0];
    const menu = await fetch(url + "/api/menu", { headers: { cookie } });
    assert.equal(menu.status, 200);
    const guest = menu.headers.get("set-cookie").split(";")[0];
    const placed = await post(
      "orders",
      {
        key: randomUUID(),
        phone,
        name: "Fixture",
        mode: "pickup",
        items: [{ id: 1, sizeId: 1, qty: 1, price: 45000 }],
        total: 45000,
        payment: "naqd",
      },
      guest + "; " + cookie,
    );
    assert.equal(placed.status, 201);
    const login = await post("admin/login", credentials);
    const upload = await fetch(url + "/api/admin/upload", {
      method: "POST",
      headers: {
        cookie: login.headers.get("set-cookie").split(";")[0],
        "content-type": "image/png",
      },
      body: fs.readFileSync(
        path.join(__dirname, "../public/assets/logo-1.png"),
      ),
    });
    assert.equal(upload.status, 200);
    const photo = (await upload.json()).image;
    const bytes = Buffer.from(await (await fetch(url + photo)).arrayBuffer());
    assert.ok(bytes.length > 100);
    await checkServer(db.schema, credentials, cookie, photo, bytes);
    await checkServer(db.schema, credentials, cookie, photo, bytes);
    console.log(
      "PASS production restart, health, secure admin cookie, account, order and image",
    );
    const source = read(await dump(db));
    created = (await migrate(restored, source, "restore")) === "verified";
    assert.ok(created);
    await assert.rejects(migrate(restored, source, "restore"));
    verify(source, await restored.tx((c) => snapshot(c)));
    const next = await restored
      .prepare("INSERT INTO categories(name) VALUES (?) RETURNING id")
      .get("Restored");
    assert.equal(next.id, 8);
    console.log(
      "PASS backup restore, no overwrite, row comparison and identity sequence",
    );
  } finally {
    try {
      if (created)
        await restored.query("DROP SCHEMA " + restored.schema + " CASCADE");
    } finally {
      await restored.close();
      await app.close();
    }
  }
}
main().catch((e) => {
  console.error(
    "Persistence check failed",
    e.code || e.name,
    e.stack
      ?.split("\n")
      .filter((x) => x.includes("postgres-restart.js"))
      .map((x) => x.match(/js:(\d+)/)?.[1]),
  );
  process.exitCode = 1;
});
