const crypto = require("node:crypto");
const { db, tx } = require("../db");
const { check } = require("./settings");
const customer = require("./customer");
const hash = (v) => crypto.createHash("sha256").update(v).digest("hex");
const token = () => crypto.randomBytes(32).toString("hex");
const derive = (password, salt) =>
  new Promise((resolve, reject) =>
    crypto.scrypt(
      password,
      salt,
      64,
      { N: 32768, maxmem: 64 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );
const options = {
  httpOnly: true,
  sameSite: "strict",
  secure: process.env.NODE_ENV === "production",
  path: "/",
};
function read(req, key) {
  return req.headers.cookie?.match(
    new RegExp("(?:^|; *)" + key + "=([a-f0-9]{64})(?:;|$)"),
  )?.[1];
}
async function guest(req, res, next) {
  const id = read(req, "qp_guest") || token();
  if (!read(req, "qp_guest"))
    res.cookie("qp_guest", id, { ...options, maxAge: 180 * 86400000 });
  req.owner = hash(id);
  if (!req.customer) await customer.attach(req);
  if (req.customerId) req.owner = "customer:" + req.customerId;
  next();
}
async function login(req, res) {
  const { username, password } = req.body;
  check(
    typeof password === "string" &&
      password.length <= 256 &&
      typeof username === "string",
  );
  const a = await db
    .prepare("SELECT * FROM admins WHERE username=?")
    .get(username.trim());
  if (
    !a &&
    process.env.QP_ISOLATED === "1" &&
    (!process.env.LOCAL_ADMIN_LOGIN || !process.env.LOCAL_ADMIN_PASSWORD)
  )
    check(
      false,
      "Lokal admin uchun .env faylida LOCAL_ADMIN_LOGIN va LOCAL_ADMIN_PASSWORD ni sozlang",
      503,
    );
  if (
    !a &&
    process.env.NODE_ENV === "production" &&
    !(await db.prepare("SELECT 1 FROM admins LIMIT 1").get())
  )
    console.warn("Admin provisioning required: no accounts");
  const [salt, expected] = a?.password_hash.split(":") || [token(), ""];
  const key = await derive(password, salt);
  check(
    expected?.length === 128 &&
      crypto.timingSafeEqual(key, Buffer.from(expected, "hex")),
    "Login yoki parol noto‘g‘ri",
    401,
  );
  const id = token(),
    maxAge = 12 * 3600000;
  await tx(async () => {
    await db.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
    const inserted = await db
      .prepare(
        "INSERT INTO sessions(hash,admin,expires) SELECT ?,id,? FROM admins WHERE id=? AND password_hash=?",
      )
      .run(hash(id), Date.now() + maxAge, a.id, a.password_hash);
    check(inserted.changes === 1, "Qayta kiring", 401);
  });
  res.cookie("qp_admin", id, { ...options, maxAge }).json({ ok: true });
}
async function syncLocalAdmin() {
  if (process.env.QP_ISOLATED !== "1") return false;
  const username = String(process.env.LOCAL_ADMIN_LOGIN || "");
  const password = String(process.env.LOCAL_ADMIN_PASSWORD || "");
  if (!username && !password) return false;
  check(/^[a-zA-Z0-9_.-]{3,40}$/.test(username), "LOCAL_ADMIN_LOGIN noto‘g‘ri");
  check(
    password.length >= 12 && password.length <= 256,
    "LOCAL_ADMIN_PASSWORD kamida 12 belgidan iborat bo‘lishi kerak",
  );
  const current = await db
    .prepare("SELECT id,password_hash FROM admins WHERE username=?")
    .get(username);
  const [oldSalt, oldHash] = current?.password_hash.split(":") || [];
  let unchanged = false;
  if (oldSalt && oldHash?.length === 128) {
    const checkKey = await derive(password, oldSalt);
    unchanged = crypto.timingSafeEqual(checkKey, Buffer.from(oldHash, "hex"));
  }
  if (unchanged) return false;
  const salt = token();
  const key = await derive(password, salt);
  const hashValue = salt + ":" + key.toString("hex");
  if (!current) {
    await db
      .prepare(
        "INSERT INTO admins(username,password_hash,created_at) VALUES(?,?,?)",
      )
      .run(username, hashValue, new Date().toISOString());
    return true;
  }
  await db
    .prepare("UPDATE admins SET password_hash=? WHERE id=?")
    .run(hashValue, current.id);
  await db.prepare("DELETE FROM sessions WHERE admin=?").run(current.id);
  return true;
}
async function valid(req) {
  const id = read(req, "qp_admin");
  return (
    id &&
    (await db
      .prepare("SELECT admin FROM sessions WHERE hash=? AND expires>?")
      .get(hash(id), Date.now()))
  );
}
async function guard(req, res, next) {
  const session = await valid(req);
  check(session, "Qayta kiring", 401);
  req.adminId = session.admin;
  next();
}
async function changePassword(req, res) {
  const { current, password } = req.body;
  check(
    typeof current === "string" &&
      current.length <= 256 &&
      typeof password === "string" &&
      password.trim().length >= 12 &&
      password.length <= 256 &&
      current !== password,
    "Yangi parol avvalgisidan farq qilsin va kamida 12 belgidan iborat bo‘lsin",
  );
  const account = await db
    .prepare("SELECT password_hash FROM admins WHERE id=?")
    .get(req.adminId);
  const [salt, stored] = account.password_hash.split(":");
  const oldKey = await derive(current, salt);
  check(
    /^[a-f0-9]{128}$/i.test(stored) &&
      crypto.timingSafeEqual(oldKey, Buffer.from(stored, "hex")),
    "Hozirgi parol noto‘g‘ri",
    400,
  );
  const nextSalt = token();
  const nextKey = await derive(password, nextSalt);
  await tx(async () => {
    check(await valid(req), "Qayta kiring", 401);
    const result = await db
      .prepare(
        "UPDATE admins SET password_hash=? WHERE id=? AND password_hash=?",
      )
      .run(
        nextSalt + ":" + nextKey.toString("hex"),
        req.adminId,
        account.password_hash,
      );
    check(result.changes === 1, "Qayta kiring", 401);
    await db.prepare("DELETE FROM sessions WHERE admin=?").run(req.adminId);
    await require("./activity").record("password_changed", null, req.adminId);
  });
  require("./events").revoke(req);
  res.clearCookie("qp_admin", options).json({ ok: true });
}
async function logout(req, res) {
  await db
    .prepare("DELETE FROM sessions WHERE hash=?")
    .run(hash(read(req, "qp_admin")));
  res.clearCookie("qp_admin", options).json({ ok: true });
}
module.exports = {
  guest,
  login,
  guard,
  logout,
  changePassword,
  valid,
  hash,
  token,
  derive,
  syncLocalAdmin,
  read,
};
