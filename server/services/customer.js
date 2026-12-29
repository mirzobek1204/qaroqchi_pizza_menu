"use strict";
const crypto = require("node:crypto");
const { db, nowIso, tx } = require("../db");
const { check, str, int } = require("./settings");

const otpRules = { resend: 60, lifetime: 180 };
const localSecret = crypto.randomBytes(32);
const secret = () => process.env.SESSION_SECRET || localSecret;
const hash = (value) =>
  crypto.createHmac("sha256", secret()).update(String(value)).digest("hex");
const token = () => crypto.randomBytes(32).toString("hex");
const normalizePhone = (value) => {
  const phone = String(value || "").replace(/[\s()-]/g, "");
  check(
    /^\+998[1-9]\d{8}$/.test(phone),
    "Telefon raqamini +998 XX XXX XX XX shaklida kiriting",
  );
  return phone;
};
const cookieId = (req) =>
  req.headers.cookie?.match(/(?:^|; *)qp_customer=([a-f0-9]{64})(?:;|$)/)?.[1];
async function current(req) {
  const id = cookieId(req);
  if (!id) return null;
  return (
    (await db
      .prepare(
        "SELECT c.* FROM customer_sessions s JOIN customers c ON c.id=s.customer_id WHERE s.hash=? AND s.expires>? ",
      )
      .get(hash(id), Date.now())) || null
  );
}
async function attach(req) {
  const customer = await current(req);
  req.customer = customer;
  req.customerId = customer?.id || null;
  return customer;
}
function cookieOptions(maxAge = 30 * 86400000) {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}
async function register(req, res, previousOwner) {
  check(!(await current(req)), "Profil allaqachon ochilgan", 409);
  const session = token(),
    now = nowIso(),
    recovery = req.body.recovery;
  const id = await tx(async () => {
    let id;
    if (recovery) {
      const row = await db
        .prepare("SELECT id FROM customers WHERE recovery_hash=?")
        .get(hash(str(recovery, 80)));
      check(row, "Tiklash kaliti yaroqsiz", 403);
      id = row.id;
      await db
        .prepare("UPDATE customers SET recovery_hash=NULL WHERE id=?")
        .run(id);
      await db
        .prepare("DELETE FROM customer_sessions WHERE customer_id=?")
        .run(id);
    } else {
      const given = str(req.body.given, 35),
        family = str(req.body.family, 34);
      check(
        [given, family].every((v) => /\p{L}/u.test(v)),
        "Ism va familiyani kiriting",
      );
      const raw = str(req.body.phone, 24).replace(/[\s()-]/g, "");
      const phone = normalizePhone(/^\d{9}$/.test(raw) ? "+998" + raw : raw);
      // phone remains the unique verified identity key. Unverified contacts never match it.
      id = (
        await db
          .prepare(
            "INSERT INTO customers(phone,contact_phone,name,verified_at,created_at,updated_at) VALUES(?,?,?,?,?,?) RETURNING id",
          )
          .get(
            "unverified:" + token(),
            phone,
            given + " " + family,
            "",
            now,
            now,
          )
      ).id;
      // An existing device cookie, matching normalized phone and explicit
      // opt-in are all required. No account lookup or transfer on recovery.
      if (previousOwner && req.body.importOrders === true) {
        await db
          .prepare(
            "UPDATE orders SET customer_id=?,owner=? WHERE customer_id IS NULL AND owner=? AND phone=?",
          )
          .run(id, "customer:" + id, previousOwner, phone);
      }
    }
    await db
      .prepare(
        "INSERT INTO customer_sessions(hash,customer_id,expires,created_at) VALUES(?,?,?,?)",
      )
      .run(hash(session), id, Date.now() + 30 * 86400000, now);
    return id;
  });
  res
    .cookie("qp_customer", session, cookieOptions())
    .set("Cache-Control", "no-store")
    .json({ ok: true, id });
}
async function recovery(req, res) {
  check(req.customerId, "Profilga kiring", 401);
  const value = token();
  await db
    .prepare("UPDATE customers SET recovery_hash=? WHERE id=?")
    .run(hash(value), req.customerId);
  res.set("Cache-Control", "no-store").json({ value });
}
async function requestCode(req, res, sms) {
  const phone = normalizePhone(req.body.phone);
  const provider = process.env.SMS_PROVIDER || "mock";
  const mock =
    provider === "mock" &&
    ["test", "development"].includes(process.env.NODE_ENV);
  const code = String(crypto.randomInt(100000, 1000000));
  const ip = hash(req.ip || "local");
  const registration = !(await db
    .prepare("SELECT 1 FROM customers WHERE phone=?")
    .get(phone));
  if (!mock) {
    const { amount, budget } = require("./sms").liveConfig(provider);
    check(
      (
        await db
          .prepare(
            "SELECT COALESCE(sum(amount),0) AS spent FROM sms_reservations",
          )
          .get()
      ).spent +
        amount <=
        budget,
      "SMS limiti tugadi",
      429,
    );
    if (provider === "devsms") {
      const balance = await require("./devsms")
        .balance()
        .catch(() => null);
      check(
        balance !== null,
        "DevSMS balansini tekshirib bo‘lmadi. SMS yuborilmadi",
        503,
      );
      check(balance >= amount, "SMS uchun mablag‘ yetarli emas", 503);
    }
  }
  const now = Date.now();
  const key = crypto.randomUUID();
  const id = await tx(async () => {
    const since = (ms) => new Date(now - ms).toISOString();
    const count = db.prepare(
      "SELECT count(*) n FROM customer_otps WHERE phone=? AND created_at>?",
    );
    check(
      !(await count.get(phone, since(otpRules.resend * 1000))).n,
      "Yangi kodni 60 soniyadan keyin so‘rang",
      429,
    );
    check(
      (await count.get(phone, since(3600000))).n < 4 &&
        (await count.get(phone, since(86400000))).n < 8,
      "SMS limiti tugadi. Keyinroq urinib ko‘ring",
      429,
    );
    check(
      (
        await db
          .prepare(
            "SELECT count(*) n FROM customer_otps WHERE ip=? AND created_at>?",
          )
          .get(ip, since(3600000))
      ).n < 15,
      "Biroz kutib qayta urinib ko‘ring",
      429,
    );
    if (!mock) {
      const config = require("./sms").liveConfig(provider);
      const { amount, daily, budget } = config;
      const used = await db
        .prepare(
          "SELECT coalesce(sum(amount),0) spent,count(CASE WHEN created_at>? THEN 1 END) today FROM sms_reservations",
        )
        .get(now - 86400000);
      check(
        used.today < daily && used.spent + amount <= budget,
        "SMS limiti tugadi",
        429,
      );
      // Reserve before transport. A timeout is ambiguous and must remain billable.
      await db
        .prepare(
          "INSERT INTO sms_reservations(provider,amount,created_at,request_id) VALUES(?,?,?,?)",
        )
        .run(provider, amount, now, key);
    }
    await db
      .prepare("UPDATE customer_otps SET used=1 WHERE phone=? AND used=0")
      .run(phone);
    return (
      await db
        .prepare(
          "INSERT INTO customer_otps(phone,code_hash,expires,ip,created_at,used) VALUES(?,?,?,?,?,1) RETURNING id",
        )
        .get(
          phone,
          hash(phone + ":" + code),
          now + otpRules.lifetime * 1000,
          ip,
          nowIso(),
        )
    ).id;
  });
  await sms(phone, code, registration, key);
  // Never resurrect an older code if a later request was made.
  check(
    (
      await db
        .prepare(
          "UPDATE customer_otps SET used=0 WHERE id=? AND id=(SELECT max(id) FROM customer_otps WHERE phone=?) AND expires>?",
        )
        .run(id, phone, Date.now())
    ).changes,
    "Yangi kod so‘rang",
    409,
  );
  return { ok: true, ...(mock ? { devCode: code } : {}) };
}
async function verify(req, res) {
  const phone = normalizePhone(req.body.phone);
  const code = String(req.body.code || "");
  check(/^\d{6}$/.test(code), "Tasdiqlash kodini kiriting");
  const row = await db
    .prepare(
      "SELECT * FROM customer_otps WHERE phone=? AND used=0 ORDER BY id DESC LIMIT 1",
    )
    .get(phone);
  check(
    row && row.expires > Date.now(),
    "Kod muddati tugagan. Yangi kod so‘rang",
    400,
  );
  check(row.attempts < 5, "Urinishlar limiti tugadi. Yangi kod so‘rang", 429);
  const good = crypto.timingSafeEqual(
    Buffer.from(row.code_hash),
    Buffer.from(hash(phone + ":" + code)),
  );
  if (!good) {
    check(
      (
        await db
          .prepare(
            "UPDATE customer_otps SET attempts=attempts+1 WHERE id=? AND attempts<5 AND used=0 AND expires>?",
          )
          .run(row.id, Date.now())
      ).changes,
      "Yangi kod so‘rang",
      429,
    );
    check(false, "Tasdiqlash kodi noto‘g‘ri");
  }
  const session = token();
  const customer = await tx(async () => {
    const now = nowIso();
    let account = await db
      .prepare("SELECT * FROM customers WHERE phone=?")
      .get(phone);
    if (!account) {
      const name = str(req.body.name || "", 70, false);
      check(
        name.length >= 2,
        "Ro‘yxatdan o‘tish uchun ismingizni kiriting",
        422,
      );
      await db
        .prepare(
          "INSERT INTO customers(phone,name,verified_at,created_at,updated_at) VALUES(?,?,?,?,?)",
        )
        .run(phone, name, now, now, now);
      account = await db
        .prepare("SELECT * FROM customers WHERE phone=?")
        .get(phone);
    }
    check(
      (
        await db
          .prepare(
            "UPDATE customer_otps SET used=1 WHERE id=? AND used=0 AND attempts<5 AND expires>?",
          )
          .run(row.id, Date.now())
      ).changes,
      "Yangi kod so‘rang",
      409,
    );
    await db
      .prepare("DELETE FROM customer_sessions WHERE expires<=? OR hash=?")
      .run(Date.now(), hash(cookieId(req) || ""));
    await db
      .prepare(
        "INSERT INTO customer_sessions(hash,customer_id,expires,created_at) VALUES(?,?,?,?)",
      )
      .run(hash(session), account.id, Date.now() + 30 * 86400000, now);
    return account;
  });
  res.cookie("qp_customer", session, cookieOptions());
  return {
    ok: true,
    customer: { id: customer.id, name: customer.name, phone: customer.phone },
  };
}
async function logout(req, res) {
  const id = cookieId(req);
  if (id)
    await db
      .prepare("DELETE FROM customer_sessions WHERE hash=?")
      .run(hash(id));
  res.clearCookie("qp_customer", cookieOptions(0)).json({ ok: true });
}
async function profile(c) {
  return {
    id: c.id,
    name: c.name,
    phone: c.contact_phone || c.phone,
    verified: !!c.verified_at,
    preferences: JSON.parse(c.preferences || "{}"),
    addresses: await db
      .prepare(
        "SELECT id,address,entrance,label,apartment,landmark,lat,lng FROM customer_addresses WHERE customer_id=? ORDER BY consent_at DESC",
      )
      .all(c.id),
    favorites: (
      await db
        .prepare(
          "SELECT product_id FROM customer_favorites WHERE customer_id=? ORDER BY product_id",
        )
        .all(c.id)
    ).map((row) => row.product_id),
  };
}
async function update(c, b) {
  await tx(async () => {
    if (b.action === "preferences") {
      c.preferences = JSON.stringify({
        orders: b.orders === true,
        promos: b.promos === true,
      });
      await db
        .prepare("UPDATE customers SET preferences=? WHERE id=?")
        .run(c.preferences, c.id);
    } else if (b.action === "address") {
      check(b.consent === true, "Manzilni saqlashga rozilik bering");
      const address = str(b.address, 250),
        apartment = str(b.apartment || "", 40, false),
        landmark = str(b.landmark || "", 160, false);
      const { lat = null, lng = null } = b;
      check(
        address.length >= 4 &&
          ((lat === null && lng === null) ||
            (Number.isFinite(lat) &&
              Math.abs(lat) <= 90 &&
              Number.isFinite(lng) &&
              Math.abs(lng) <= 180)),
        "Manzilni tekshiring",
      );
      const prior = await db
        .prepare(
          "SELECT id FROM customer_addresses WHERE customer_id=? AND address=? AND apartment=?",
        )
        .get(c.id, address, apartment);
      if (b.id != null) {
        const id = int(b.id, 1);
        check(!prior || prior.id === id, "Bu manzil avval saqlangan");
        check(
          (
            await db
              .prepare(
                "UPDATE customer_addresses SET address=?,apartment=?,landmark=?,lat=?,lng=?,consent_at=? WHERE id=? AND customer_id=?",
              )
              .run(address, apartment, landmark, lat, lng, nowIso(), id, c.id)
          ).changes,
          "Manzil topilmadi",
          404,
        );
      } else if (prior)
        await db
          .prepare(
            "UPDATE customer_addresses SET landmark=?,lat=?,lng=?,consent_at=? WHERE id=?",
          )
          .run(landmark, lat, lng, nowIso(), prior.id);
      else {
        check(
          (
            await db
              .prepare(
                "SELECT count(*) n FROM customer_addresses WHERE customer_id=?",
              )
              .get(c.id)
          ).n < 20,
          "20 tagacha manzil saqlash mumkin",
        );
        await db
          .prepare(
            "INSERT INTO customer_addresses(customer_id,address,apartment,landmark,lat,lng,consent_at) VALUES(?,?,?,?,?,?,?)",
          )
          .run(c.id, address, apartment, landmark, lat, lng, nowIso());
      }
      await db
        .prepare(
          "UPDATE customer_addresses SET entrance=?,label=? WHERE customer_id=? AND address=? AND apartment=?",
        )
        .run(
          str(b.entrance || "", 100, false),
          str(b.label || "", 30, false),
          c.id,
          address,
          apartment,
        );
    } else if (b.action === "remove-address") {
      check(
        (
          await db
            .prepare(
              "DELETE FROM customer_addresses WHERE id=? AND customer_id=?",
            )
            .run(int(b.id, 1), c.id)
        ).changes,
        "Manzil topilmadi",
        404,
      );
    } else if (b.action === "favorite") {
      check(
        typeof b.enabled === "boolean" &&
          (await db
            .prepare("SELECT 1 FROM products WHERE id=? AND sample=0")
            .get(int(b.id, 1))),
        "Taom topilmadi",
      );
      await db
        .prepare(
          b.enabled
            ? "INSERT INTO customer_favorites(customer_id,product_id) VALUES(?,?) ON CONFLICT DO NOTHING"
            : "DELETE FROM customer_favorites WHERE customer_id=? AND product_id=?",
        )
        .run(c.id, b.id);
    } else {
      const name = str(b.name, 70);
      check(
        !c.contact_phone ||
          name.split(/\s+/).filter((x) => /\p{L}/u.test(x)).length >= 2,
        "Ism va familiya kiriting",
      );
      check(name.length >= 2, "Ismingizni kiriting");
      await db
        .prepare(
          "UPDATE customers SET name=?,contact_phone=?,updated_at=? WHERE id=?",
        )
        .run(
          name,
          c.contact_phone && b.phone !== undefined
            ? normalizePhone(b.phone)
            : c.contact_phone,
          nowIso(),
          c.id,
        );
      if (c.contact_phone && b.phone !== undefined)
        c.contact_phone = normalizePhone(b.phone);
      c.name = name;
    }
  });
  return await profile(c);
}
async function list(query = {}) {
  const { where, args, offset } = require("./reports").pageFilter(
    query,
    "c.created_at",
  );
  where.push(
    "NOT EXISTS (SELECT 1 FROM archive_entries ar WHERE ar.kind='customers' AND ar.subject=c.id)",
  );
  if (query.q) {
    const term =
      "%" + require("./settings").str(query.q, 90).toLowerCase() + "%";
    where.push(
      "(lower(c.name) LIKE ? OR COALESCE(c.contact_phone,c.phone) LIKE ?)",
    );
    args.push(term, term.replace(/ /g, ""));
  }
  const segment = new Map([
    ["new", "=0"],
    ["once", "=1"],
    ["returning", ">1"],
  ]).get(query.segment);
  const having = segment
    ? " HAVING count(CASE WHEN o.status='done' THEN 1 END)" + segment
    : "";
  if (query.page) args.push(offset);
  return await db
    .prepare(
      `SELECT c.id,c.name,COALESCE(c.contact_phone,c.phone) AS phone,c.created_at,c.verified_at,
    count(o.id) total_orders, count(CASE WHEN o.status='done' THEN 1 END) completed_orders,
    COALESCE(sum(CASE WHEN o.status='done' THEN o.total ELSE 0 END),0) total_spent,
    max(o.created_at) last_order_at FROM customers c LEFT JOIN orders o ON o.customer_id=c.id ${where.length ? "WHERE " + where.join(" AND ") : ""} GROUP BY c.id ${having} ORDER BY c.id DESC ${query.page ? "LIMIT 13 OFFSET ?" : ""}`,
    )
    .all(...args);
}
module.exports = {
  register,
  recovery,
  otpRules,
  profile,
  update,
  normalizePhone,
  hash,
  current,
  attach,
  requestCode,
  verify,
  logout,
  list,
};
