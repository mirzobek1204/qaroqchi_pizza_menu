const $ = (q, root = document) => root.querySelector(q);
const $$ = (q, root = document) => [...root.querySelectorAll(q)];
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (s) => "&#" + s.charCodeAt(0) + ";");
const priceFormat = new Intl.NumberFormat("ru-RU");
const money = (n) => priceFormat.format(Number(n)) + " so‘m";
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
let clockOffset = 0;
const serverNow = () => Date.now() + clockOffset;
const localTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Tashkent",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const localStamp = (t) => localTime.format(new Date(t));
const hoursText = (r) =>
  r.start
    ? r.start === r.end
      ? "Kun-u tun"
      : r.start + " – " + r.end
    : "Ish vaqti belgilanmagan";
const reasonText = (r) =>
  r.reason +
  (r.nextOpening ? " · Qayta ochilish " + dateTime(r.nextOpening) : "");
function tickClock() {
  const now = serverNow(),
    value = localStamp(now).slice(-5);
  for (const el of $$("time[data-clock], #beruniy"))
    if (el.textContent !== value) el.dateTime = el.textContent = value;
  clearTimeout(tickClock.timer);
  if (!document.hidden)
    tickClock.timer = setTimeout(tickClock, 60020 - (now % 60000));
}
document.addEventListener("visibilitychange", tickClock);
async function api(path, body) {
  const started = Date.now();
  const file = body instanceof File;
  const response = await fetch(
    "/api/" + path,
    body === undefined
      ? { signal: AbortSignal.timeout(20000) }
      : {
          signal: AbortSignal.timeout(file ? 60000 : 30000),
          method: "POST",
          headers: { "Content-Type": file ? body.type : "application/json" },
          body: file ? body : JSON.stringify(body),
        },
  );
  const timestamp = Number(response.headers.get("X-Server-Time"));
  if (timestamp && Date.now() - started < 3000) {
    clockOffset = timestamp - Math.round((started + Date.now()) / 2);
    tickClock();
  }
  const data = await response.json().catch(() => {
    throw Object.assign(
      new Error("Server javob bermadi. Qayta urinib ko‘ring."),
      { status: response.status },
    );
  });
  if (!response.ok)
    throw Object.assign(Error(data.error), {
      status: response.status,
      code: data.code,
      activeOrderId: data.activeOrderId,
    });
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
  toast(
    e.status
      ? e.message
      : e.name === "AbortError" || e.name === "TimeoutError"
        ? "Server javobi uzoq davom etdi. Qayta urinib ko‘ring."
        : "Serverga ulanib bo‘lmadi. Internetni tekshiring va qayta urinib ko‘ring.",
  );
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
  const page = cls.includes("order-page");
  if (dialog.open && page !== dialog.classList.contains("order-page"))
    dialog.close();
  if (page) dialog.setAttribute("role", "main");
  else dialog.removeAttribute("role");
  const prior = dialog.dataset.view,
    focused = dialog.contains(document.activeElement)
      ? document.activeElement
      : null;
  const action = focused?.dataset.act;
  const scroll = dialog.scrollTop;
  const bottom = cls.split(" ").includes("bottom-sheet");
  if (!dialog.open || prior !== cls) {
    dialog.removeAttribute("data-tall");
    dialog.style.removeProperty("--drag-height");
  }
  dialog.dataset.view = cls;
  dialog.className = cls;
  dialog.innerHTML =
    (page
      ? ""
      : bottom
        ? `<div class="sheet-bar">${btn("resize", "<i></i>", "grip", "Oynani kengaytirish", 'aria-expanded="false"')}${closeButton()}</div>`
        : closeButton()) + html;
  if (bottom) setTall(dialog.hasAttribute("data-tall"));
  dialog.setAttribute(
    "aria-label",
    $("h2", dialog)?.textContent || "Tafsilotlar",
  );
  if (!dialog.open) {
    if (page) dialog.show();
    else dialog.showModal();
    dialog.scrollTop = 0;
  } else if (prior === cls) {
    dialog.scrollTop = scroll;
    if (action)
      $$("[data-act]", dialog)
        .find((el) => el.dataset.act === action)
        ?.focus({ preventScroll: true });
    else if (focused?.name)
      $$("[name]", dialog)
        .find((el) => el.name === focused.name)
        ?.focus({ preventScroll: true });
  } else {
    dialog.scrollTop = 0;
    $(".close, .cart-title button, .page-back", dialog)?.focus({
      preventScroll: true,
    });
  }
}
function setTall(tall) {
  dialog.toggleAttribute("data-tall", tall);
  const grip = $(".grip", dialog);
  grip?.setAttribute("aria-expanded", String(tall));
  grip?.setAttribute(
    "aria-label",
    tall ? "Oynani kichraytirish" : "Oynani kengaytirish",
  );
}
let drag;
dialog.addEventListener("pointerdown", (e) => {
  const grip = e.target.closest(".grip");
  if (!grip || e.button !== 0 || !e.isPrimary) return;
  grip.setPointerCapture(e.pointerId);
  drag = {
    id: e.pointerId,
    start: e.clientY,
    height: dialog.offsetHeight,
    tall: dialog.hasAttribute("data-tall"),
  };
});
dialog.addEventListener("pointermove", (e) => {
  if (drag?.id !== e.pointerId) return;
  const distance = drag.start - e.clientY;
  if (Math.abs(distance) > 4)
    dialog.style.setProperty(
      "--drag-height",
      Math.max(100, drag.height + distance) + "px",
    );
});
function finishDrag(e) {
  if (drag?.id !== e.pointerId) return;
  const { start, tall } = drag;
  drag = null;
  dialog.style.removeProperty("--drag-height");
  if (e.type !== "pointerup") return;
  const distance = e.clientY - start;
  if (distance > 70 && !tall) closeSheet();
  else if (Math.abs(distance) > 32) setTall(distance < 0);
  else if (Math.abs(distance) < 5) setTall(!tall);
}
for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
  dialog.addEventListener(name, finishDrag);
dialog.addEventListener("click", (e) => {
  if (e.detail === 0 && e.target.closest(".grip"))
    setTall(!dialog.hasAttribute("data-tall"));
});
dialog.addEventListener("keydown", (e) => {
  if (e.target.closest(".grip") && ["ArrowUp", "ArrowDown"].includes(e.key)) {
    e.preventDefault();
    setTall(e.key === "ArrowUp");
  }
});
function closeSheet() {
  if (dialog.dataset.locked === "true") return;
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
  drag = null;
  document.body.append($("#notice"));
  dialog.innerHTML = "";
});
function connect(prefix, refresh, onChange, health = () => {}) {
  let stopped = false,
    running = false,
    queued,
    started = Date.now();
  async function schedule(event) {
    if (stopped) return;
    if (running) {
      queued = queued && queued !== event ? "sync" : event;
      return;
    }
    running = true;
    try {
      await refresh(event);
    } finally {
      running = false;
      if (queued) {
        const pending = queued;
        queued = null;
        schedule(pending);
      }
    }
  }
  let firstSync = true;
  let stream,
    last = Date.now(),
    online = false;
  const seen = new Set();
  function mark(ok) {
    last = Date.now();
    online = ok;
    health(ok);
  }
  function open() {
    stream?.close();
    stream = new EventSource("/api/" + prefix + "events");
    stream.onopen = () => mark(true);
    stream.onerror = () => mark(false);
    stream.addEventListener("pulse", () => mark(true));
    stream.addEventListener("change", (e) => {
      mark(true);
      if (seen.has(e.lastEventId)) return;
      if (seen.size >= 256) seen.delete(seen.values().next().value);
      seen.add(e.lastEventId);
      const event = JSON.parse(e.data);
      Promise.resolve(onChange?.(event)).catch(() => schedule("sync"));
    });
    stream.onmessage = (e) => {
      mark(true);
      if (!prefix && firstSync && e.data === "sync") {
        firstSync = false;
        return;
      }
      schedule(e.data);
    };
  }
  open();
  let fallback = 0;
  const timer = setInterval(() => {
    if (
      !online ||
      Date.now() - last > 22500 ||
      (!prefix && ++fallback % 25 === 0)
    )
      schedule("sync");
    if (Date.now() - last > 22500 || stream.readyState === EventSource.CLOSED) {
      mark(false);
      open();
    }
  }, 12000);
  const focus = () => {
    if ((!prefix || !online) && Date.now() - started > 500) {
      started = Date.now();
      schedule("sync");
    }
  };
  window.addEventListener("online", focus);
  window.addEventListener("focus", focus);
  return () => {
    stopped = true;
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
  rejected: "Rad etildi",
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
  o.refunded
    ? "Pul qaytarildi"
    : o.mode === "pickup" && s === "done"
      ? "Olib ketildi"
      : labels[s];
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
  `${o.items.map((x) => `<div class="between"><span>${x.qty} × ${esc(x.product_name)} · ${esc(x.size_label)}${x.components ? `<small> · ${esc(x.components)}</small>` : ""}</span><b>${money(x.line_total)}</b></div>`).join("")}${o.bonus_used ? `<div class="between">Bonus<b>−${money(o.bonus_used)}</b></div>` : ""}${o.discount ? `<div class="between">Chegirma <b>−${money(o.discount)}</b></div>` : ""}${o.mode === "delivery" ? `<div class="between">Yetkazish <b>${deliveryPrice(o.delivery_fee)}</b></div>` : ""}<div class="between total">${o.payment_method === "karta" ? "Karta" : "Naqd"}<b>${money(o.total)}</b></div>`;
const photo = (p, cls = "", full = false) =>
  `<img class="${cls}" loading="lazy" decoding="async" src="${esc((full ? p.image : p.image?.replace(/^\/assets\/food\/(\d+\.webp)$/, "/assets/small/$1")) || "/assets/logo.webp")}" alt="${esc(p.name)}">`;
document.addEventListener(
  "error",
  (e) => {
    if (
      e.target.tagName === "IMG" &&
      !e.target.closest(".map-shell") &&
      !e.target.src.endsWith("logo.webp")
    )
      e.target.src = e.target.src.includes("/assets/small/")
        ? e.target.src.replace("/assets/small/", "/assets/food/")
        : "/assets/logo.webp";
  },
  true,
);
function ask(title, yes, no = "Ortga qaytish") {
  return new Promise((resolve) => {
    const box = document.createElement("dialog");
    box.className = "qp-ask";
    box.setAttribute("aria-label", title);
    box.innerHTML =
      '<div class="stack"><h2>' +
      esc(title) +
      '</h2><button type="button" autofocus>' +
      esc(no) +
      '</button><button type="button" class="primary">' +
      esc(yes) +
      "</button></div>";
    document.body.append(box);
    box.querySelector("button").onclick = () => box.close();
    box.querySelector(".primary").onclick = () => box.close("yes");
    box.onclose = () => {
      box.remove();
      resolve(box.returnValue === "yes");
    };
    box.showModal();
  });
}

function km(meters) {
  return (meters / 1000).toFixed(2).replace(".", ",") + " km";
}

function orderDeadline(o) {
  if (["cancelled", "done"].includes(o.status)) return "";
  const start = o.timeline?.preparing || o.timeline?.accepted || o.created_at;
  const prep = o.prep_minutes
    ? Date.parse(start) + 60000 * o.prep_minutes
    : null;
  const travel =
    o.travel_minutes && o.mode === "delivery"
      ? (Date.parse(o.timeline?.delivering || o.timeline?.ready) || prep || 0) +
        o.travel_minutes * 60000
      : null;
  const end = o.status === "delivering" || o.status === "ready" ? travel : prep;
  return { end, prep, travel };
}
function deadline(o) {
  const { end, prep, travel } = orderDeadline(o) || {};
  if (!end || end < 1e12) return "";
  return (
    '<small class="deadline" data-end="' +
    end +
    '">' +
    (prep && !o.timeline?.ready
      ? "Tayyor bo‘lishi " + localStamp(prep).slice(-5) + " · "
      : "") +
    (travel ? "Yetib borishi " + localStamp(travel).slice(-5) + " · " : "") +
    "<b>" +
    remainingTime(end) +
    "</b></small>"
  );
}
function remainingTime(end) {
  const m = Math.ceil((end - serverNow()) / 60000);
  return m <= 0 ? "Kechikmoqda · " + -m + " daqiqa" : m + " daqiqa qoldi";
}
function tickDeadlines() {
  for (const el of $$("[data-end]")) {
    const end = +el.dataset.end;
    el.dataset.urgency =
      end <= serverNow()
        ? "late"
        : end < serverNow() + 300000
          ? "soon"
          : "normal";
    el.querySelector("b").textContent = remainingTime(end);
  }
}
setInterval(tickDeadlines, 10000);
document.addEventListener("visibilitychange", tickDeadlines);
