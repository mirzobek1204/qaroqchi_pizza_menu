module.exports = async function send(o, request = fetch) {
  const { TELEGRAM_BOT_TOKEN: key, TELEGRAM_CHAT_ID: chat_id } = process.env;
  if (!key || !chat_id) return;
  try {
    const text = [
      "Yangi buyurtma #" + o.order_number,
      o.customer_name,
      o.phone,
      o.mode === "pickup" ? "Olib ketish" : o.address,
      o.entrance,
      o.lat != null ? "https://maps.google.com/?q=" + o.lat + "," + o.lng : "",
      o.comment,
      ...o.items.map(
        (x) => x.qty + " × " + x.product_name + " (" + x.size_label + ")",
      ),
      "Jami " + o.total + " so‘m · " + o.payment_method,
    ]
      .filter(Boolean)
      .join("\n");
    for (let i = 0; i < text.length; i += 4000) {
      const res = await request(
        "https://api.telegram.org/bot" + key + "/sendMessage",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id, text: text.slice(i, i + 4000) }),
          signal: AbortSignal.timeout(6000),
        },
      );
      if (!res.ok) throw Error();
    }
  } catch {
    console.warn("Telegram xabari yuborilmadi");
  }
};
