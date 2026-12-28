// Two separate JS workers share just the temporary PostgreSQL schema.
const { Worker, isMainThread, parentPort } = require("node:worker_threads");
const assert = require("node:assert/strict");
const { once } = require("node:events");
async function subscriber() {
  if (
    !/^qaroqchi_qa_[a-f0-9]{24}$/.test(process.env.PG_SCHEMA) ||
    URL.parse(process.env.DATABASE_URL)?.hostname !== "127.0.0.1"
  )
    throw Error("Isolated schema required");
  const app = require("../server/index");
  const bridge = require("../server/services/events").listen();
  await bridge.ready;
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  parentPort.postMessage("http://127.0.0.1:" + server.address().port);
  parentPort.once("message", async () => {
    server.close();
    server.closeAllConnections();
    await bridge.stop();
    await require("../server/db").db.close();
  });
}
async function main() {
  process.env.QP_TEST_RELAY = "1";
  const app = await require("./fixture")();
  let worker;
  try {
    assert.ok(app.db.schema);
    worker = new Worker(__filename);
    const [url] = await once(worker, "message");
    const post = (route, body, cookie = "") =>
      fetch(app.url + "/api/" + route, {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie },
        body: JSON.stringify(body),
      });
    const admin = (await post("admin/login", app.credentials)).headers
      .get("set-cookie")
      .split(";")[0];
    const guest = (await fetch(app.url + "/api/menu")).headers
      .get("set-cookie")
      .split(";")[0];
    const response = await fetch(url + "/api/admin/events", {
      headers: { cookie: admin },
      signal: AbortSignal.timeout(6000),
    });
    assert.equal(response.headers.get("x-accel-buffering"), "no");
    const reader = response.body
      .pipeThrough(new TextDecoderStream())
      .getReader();
    assert.match((await reader.read()).value, /sync/);
    const data = {
      key: crypto.randomUUID(),
      name: "Sinov",
      phone: "+998900000000",
      mode: "pickup",
      payment: "naqd",
      items: [{ id: 1, sizeId: 1, qty: 1, price: 45000 }],
      total: 45000,
    };
    assert.equal((await post("orders", data, guest)).status, 201);
    assert.equal((await post("orders", data, guest)).status, 200);
    const event = (await reader.read()).value;
    assert.match(event, /"kind":"order","id":1/);
    assert.ok(!event.includes(data.phone));
    assert.equal((await post("orders/1/cancel", {}, guest)).status, 200);
    const change = (await reader.read()).value;
    assert.match(change, /"kind":"order","id":1/);
    assert.ok(!change.includes("committed"));
    await reader.cancel();
    console.log(
      "PASS PostgreSQL relay between workers, cookie authorization, retry deduplication, order status",
    );
  } finally {
    if (worker) {
      worker.postMessage("close");
      await once(worker, "exit");
    }
    await app.close();
  }
}
(isMainThread ? main() : subscriber()).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
