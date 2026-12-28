const { randomUUID } = require("node:crypto");
const { db, pg } = require("../db");
const auth = require("./auth");
const streams = new Set(),
  source = randomUUID();
const channel = "qp_" + (db.schema || "local");
const direct = pg && process.env.QP_LISTEN_URL;
const stamp = () => performance.timeOrigin + performance.now();
function send(c, frame) {
  if (!c.res.writableEnded && !c.res.write(frame)) c.res.end();
}
function stream(admin) {
  return (req, res) => {
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    });
    res.socket?.setNoDelay(true);
    res.flushHeaders();
    const client = {
      res,
      admin,
      owner: req.owner && auth.hash(req.owner),
      session: admin ? auth.read(req, "qp_admin") : null,
    };
    streams.add(client);
    send(client, "retry: 1500\ndata: sync\n\n");
    const timer = setInterval(async () => {
      if (admin && !(await auth.valid(req).catch(() => false)))
        return res.end();
      if (
        req.customerId &&
        (
          await require("./customer")
            .current(req)
            .catch(() => null)
        )?.id !== req.customerId
      )
        return res.end();
      send(client, "event: pulse\ndata: ok\n\n");
    }, 10000);
    res.on("close", () => {
      streams.delete(client);
      clearInterval(timer);
    });
  };
}
function revoke(req) {
  const session = auth.read(req, "qp_admin");
  for (const c of streams) if (c.admin && c.session === session) c.res.end();
}
function deliver(event) {
  require("./reports").invalidate();
  const frame = `id: ${event.key}\nevent: change\ndata: ${JSON.stringify({ kind: event.kind, id: event.id, committed: event.committed, sent: event.sent })}\n\n`;
  for (const c of streams) {
    if (c.admin) send(c, frame);
    else if (event.kind === "menu") send(c, "data: menu\n\n");
    else if (event.id && event.owner === c.owner) send(c, "data: orders\n\n");
  }
}
function notify(kind, id, owner, committed) {
  const event = {
    key: randomUUID(),
    source,
    kind,
    id,
    owner: owner && auth.hash(owner),
    committed,
    sent: stamp(),
  };
  deliver(event);
  if (direct) relay(event);
}
async function relay(event, attempt = 0) {
  try {
    await db.query("SELECT pg_notify($1,$2)", [channel, JSON.stringify(event)]);
  } catch {
    if (attempt < 4)
      setTimeout(() => relay(event, attempt + 1), 1000 * 2 ** attempt).unref();
    else console.error("Event relay unavailable");
  }
}
// LISTEN needs a dedicated, non-transaction-pooled PostgreSQL connection.
function listen() {
  if (!direct) return;
  let stopped = false,
    connectionClient,
    retryTimer;
  const { Client } = require("pg");
  const { connection } = require("../postgres");
  async function attach() {
    const c = (connectionClient = new Client(connection(direct)));
    let closed = false;
    function retry() {
      if (closed) return;
      closed = true;
      c.end().catch(() => {});
      if (!stopped) retryTimer = setTimeout(attach, 3000).unref();
    }
    c.on("error", retry);
    c.on("end", retry);
    c.on("notification", ({ payload }) => {
      try {
        const e = JSON.parse(payload);
        if (
          e.source !== source &&
          /^[a-f0-9-]{36}$/.test(e.key) &&
          ["order", "review", "menu", "customers"].includes(e.kind) &&
          (!e.id || Number.isSafeInteger(e.id))
        )
          deliver(e);
      } catch {}
    });
    try {
      await c.connect();
      await c.query("LISTEN " + channel);
      require("./reports").invalidate();
      for (const client of streams) send(client, "data: sync\n\n");
    } catch {
      retry();
    }
  }
  const ready = attach();
  return {
    ready,
    async stop() {
      stopped = true;
      clearTimeout(retryTimer);
      await connectionClient.end();
    },
  };
}
module.exports = { stream, notify, stamp, listen, revoke };
