"use strict";
const { randomUUID } = require("node:crypto");
const root = "https://devsms.uz/api/v1/";
async function request(path, options, transport) {
  const token = process.env.DEVSMS_API_TOKEN?.trim();
  if (!token) throw Error("DEVSMS_API_TOKEN missing");
  const response = await transport(root + path, {
    ...options,
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/json",
      ...options.headers,
    },
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok)
    throw Object.assign(Error("DevSMS HTTP"), { status: response.status });
  const result = await response.json();
  if (
    !result ||
    typeof result !== "object" ||
    result.success === false ||
    result.ok === false ||
    result.error ||
    ["error", "failed", "rejected"].includes(result.status)
  )
    throw Error("DevSMS rejected");
  return result;
}
async function balance(transport = fetch) {
  const result = await request("balance", { method: "GET" }, transport);
  const amount =
    result.data?.balance ??
    result.balance ??
    result.data?.amount ??
    result.data?.available_balance ??
    result.available_balance ??
    result.data;
  return (typeof amount === "number" ||
    (typeof amount === "string" && amount.trim() !== "")) &&
    Number.isFinite(Number(amount))
    ? Number(amount)
    : null;
}
async function sendOtp(
  phone,
  code,
  registration,
  idempotencyKey = randomUUID(),
  transport = fetch,
) {
  if (!/^\+998[1-9]\d{8}$/.test(phone) || !/^\d{6}$/.test(code))
    throw Error("OTP input");
  await request(
    "sms",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({
        phone: phone.slice(1),
        otp: {
          template_type: registration ? 3 : 4,
          service_name:
            process.env.DEVSMS_SERVICE_NAME?.trim() || "Qaroqchi Pizza",
          code: String(code),
        },
      }),
    },
    transport,
  );
  return { ok: true };
}
module.exports = { balance, sendOtp };
