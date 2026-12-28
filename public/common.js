const $ = (q, root = document) => root.querySelector(q);
const $$ = (q, root = document) => [...root.querySelectorAll(q)];
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (s) => "&#" + s.charCodeAt(0) + ";");
const money = (n) => Number(n).toLocaleString("ru-RU") + " so‘m";
const icon = (n, size = 21) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24"><use href="/assets/icons.svg#${n}"/></svg>`;
const btn = (a, text, cls = "", label = "", attrs = "") =>
  `<button type="button" class="${cls}" data-act="${a}" ${label ? 'aria-label="' + esc(label) + '"' : ""} ${attrs}>${text}</button>`;
const brand = `<a href="/" class="brand"><img src="/assets/logo.webp" alt=""> <span>Qaroqchi <em>Pizza</em></span></a>`;
const read = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem("qaroqchi-" + k)) ?? d;
  } catch {
    return d;
  }
};
function save(k, v) {
  try {
    localStorage.setItem("qaroqchi-" + k, JSON.stringify(v));
  } catch {
    toast("Brauzer xotirasiga saqlanmadi");
  }
}
async function api(path, body) {
  const file = body instanceof File;
  const response = await fetch(
    "/api/" + path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": file ? body.type : "application/json" },
          body: file ? body : JSON.stringify(body),
        },
  );
  const data = await response.json();
  if (!response.ok)
    throw Object.assign(Error(data.error), { status: response.status });
  return data;
}
function toast(message) {
  const box = $("#notice");
  const root = $("dialog[open]") || document.body;
  root.append(box);
  box.textContent = message;
  box.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (box.hidden = true), 3600);
}
function failure(e) {
  toast(e.status ? e.message : "Aloqa uzildi. Qayta urinib ko‘ring");
}
function actions(fn) {
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const [action, arg, arg2] = b.dataset.act.split(":");
    try {
      if (action === "close") return closeSheet();
      await fn(action, arg, arg2, b);
    } catch (err) {
      failure(err);
      if (!err.status) console.error(err);
    }
  });
}
const dialog = $("dialog");
const closeButton = () => btn("close", icon("x"), "round close", "Yopish");
function sheet(html, cls = "") {
  if ($("#notice")) document.body.append($("#notice"));
  dialog.className = cls;
  dialog.innerHTML = closeButton() + html;
  if (!dialog.open) {
    dialog.showModal();
    dialog.scrollTop = 0;
  }
}
function closeSheet() {
  dialog.close();
}
dialog.addEventListener("click", (e) => {
  const r = dialog.getBoundingClientRect();
  if (
    e.target === dialog &&
    (e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom)
  )
    closeSheet();
});
dialog.addEventListener("close", () => {
  if (dialog.open) return;
  document.body.append($("#notice"));
  dialog.innerHTML = "";
});
function connect(prefix, refresh) {
  const stream = new EventSource("/api/" + prefix + "events");
  stream.onmessage = (e) => refresh(e.data);
  const timer = setInterval(() => refresh("sync"), 12000);
  const focus = () => refresh("sync");
  window.addEventListener("online", focus);
  window.addEventListener("focus", focus);
  return () => {
    stream.close();
    clearInterval(timer);
    window.removeEventListener("online", focus);
    window.removeEventListener("focus", focus);
  };
}
const labels = {
  new: "Yangi",
  accepted: "Qabul qilindi",
  preparing: "Tayyorlanmoqda",
  ready: "Tayyor",
  delivering: "Yetkazilmoqda",
  done: "Yetkazildi",
  cancelled: "Bekor qilindi",
};
const steps = (o) => [
  "new",
  "accepted",
  "preparing",
  "ready",
  ...(o.mode === "delivery" ? ["delivering"] : []),
  "done",
];
const statusText = (o, s = o.status) =>
  o.mode === "pickup" && s === "done" ? "Olib ketildi" : labels[s];
const statusTag = (o) =>
  `<span class="tag ${o.status}">${statusText(o)}</span>`;
const dateTime = (t) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Tashkent",
  })
    .format(new Date(t))
    .replace("/", ".")
    .replace(",", " ·");
const deliveryPrice = (fee) =>
  fee ? money(fee) : '<span class="free">BEPUL</span>';
const summary = (o) =>
  `${o.items.map((x) => `<div class="between"><span>${x.qty} × ${esc(x.product_name)} · ${esc(x.size_label)}</span><b>${money(x.line_total)}</b></div>`).join("")}${o.discount ? `<div class="between">Chegirma <b>−${money(o.discount)}</b></div>` : ""}${o.mode === "delivery" ? `<div class="between">Yetkazish <b>${deliveryPrice(o.delivery_fee)}</b></div>` : ""}<div class="between total">${o.payment_method === "karta" ? "Karta" : "Naqd"}<b>${money(o.total)}</b></div>`;
const photo = (p, cls = "") =>
  `<img class="${cls}" loading="lazy" src="${esc(p.image || "/assets/logo.webp")}" alt="${esc(p.name)}">`;
document.addEventListener(
  "error",
  (e) => {
    if (e.target.tagName === "IMG" && !e.target.src.endsWith("logo.webp"))
      e.target.src = "/assets/logo.webp";
  },
  true,
);
