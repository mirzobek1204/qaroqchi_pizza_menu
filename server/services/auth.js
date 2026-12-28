const crypto = require("node:crypto");
const { db } = require("../db");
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
  await customer.attach(req);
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
    .get(username);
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
  await db.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
  await db
    .prepare("INSERT INTO sessions VALUES(?,?,?)")
    .run(hash(id), a.id, Date.now() + maxAge);
  res.cookie("qp_admin", id, { ...options, maxAge }).json({ ok: true });
}
async function valid(req) {
  const id = read(req, "qp_admin");
  return (
    id &&
    (await db
      .prepare("SELECT 1 FROM sessions WHERE hash=? AND expires>?")
      .get(hash(id), Date.now()))
  );
}
async function guard(req, res, next) {
  check(await valid(req), "Qayta kiring", 401);
  next();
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
  valid,
  hash,
  token,
  derive,
  read,
};
