"use strict";
let accessToken = "";
let tokenExpires = 0;
async function eskizToken() {
  if (accessToken && tokenExpires > Date.now() + 60000) return accessToken;
  if (!process.env.ESKIZ_EMAIL || !process.env.ESKIZ_PASSWORD)
    throw Object.assign(new Error("SMS provider is not configured"), {
      safe: true,
      status: 503,
    });
  const body = new FormData();
  body.set("email", process.env.ESKIZ_EMAIL);
  body.set("password", process.env.ESKIZ_PASSWORD);
  const response = await fetch("https://notify.eskiz.uz/api/auth/login", {
    method: "POST",
    body,
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.data?.token)
    throw Object.assign(new Error("SMS provider authentication failed"), {
      safe: true,
      status: 503,
    });
  accessToken = data.data.token;
  tokenExpires = Date.now() + 29 * 86400000;
  return accessToken;
}
function liveConfig(provider) {
  const { check } = require("./settings");
  const amount = Number(process.env.SMS_MAX_COST_UZS || 214),
    daily = Number(process.env.SMS_DAILY_LIMIT || 1),
    budget = Number(process.env.SMS_BUDGET_UZS || 214);
  const configured =
    provider === "devsms"
      ? process.env.DEVSMS_API_TOKEN?.trim()
      : provider === "eskiz" &&
        process.env.ESKIZ_EMAIL &&
        process.env.ESKIZ_PASSWORD;
  check(
    process.env.SMS_LIVE_ENABLED === "1" &&
      process.env.NODE_ENV !== "test" &&
      [amount, daily, budget].every((n) => Number.isSafeInteger(n) && n > 0) &&
      budget <= 214 &&
      configured,
    "SMS xizmati hozircha sozlanmagan",
    503,
  );
  return { amount, daily, budget };
}
async function send(phone, code, registration, key) {
  const provider = process.env.SMS_PROVIDER || "mock";
  if (
    provider === "mock" &&
    ["test", "development"].includes(process.env.NODE_ENV)
  )
    return { ok: true };
  liveConfig(provider);
  try {
    if (provider === "devsms")
      return await require("./devsms").sendOtp(phone, code, registration, key);
    const token = await eskizToken();
    const body = new FormData();
    body.set("mobile_phone", phone.replace("+", ""));
    body.set(
      "message",
      "Qaroqchi Pizza. Tasdiqlash kodingiz: " +
        code +
        ". Kodni hech kimga bermang.",
    );
    body.set("from", process.env.ESKIZ_FROM || "4546");
    const response = await fetch(
      "https://notify.eskiz.uz/api/message/sms/send",
      {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
        body,
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      },
    );
    if (response.status === 401) accessToken = "";
    if (!response.ok) throw Error();
    return { ok: true };
  } catch {
    throw Object.assign(
      new Error("SMS yuborish tasdiqlanmadi. Keyinroq urinib ko‘ring"),
      { safe: true, status: 503 },
    );
  }
}
module.exports = { send, liveConfig };
