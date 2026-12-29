let clockTimer;
let page = "home",
  all = [],
  catalog,
  audio,
  stopStream,
  period = "week",
  filter = "",
  query = "",
  version = 0,
  editor = "",
  productsFilter = 0,
  showArchive = false;
const tabs = {
  home: ["Bosh sahifa", "layout-grid"],
  orders: ["Buyurtmalar", "clipboard-list"],
  menu: ["Mahsulotlar", "pizza"],
  categories: ["Kategoriyalar", "utensils"],
  customers: ["Mijozlar", "users"],
  promo: ["Promokodlar", "tag"],
  reviews: ["Sharhlar", "star"],
  business: ["Moliya va jadval", "banknote"],
  reports: ["Hisobotlar", "chart-no-axes-column"],
  settings: ["Sozlamalar", "settings"],
  archive: ["Arxiv", "trash-2"],
  android: ["Android ilova", "smartphone"],
};
const tab = (id, [label, i]) =>
  btn(
    "tab:" + id,
    icon(i) +
      "<span>" +
      label +
      "</span>" +
      (id === "orders" ? '<b id="badge"></b>' : ""),
    id === page ? "chosen" : "",
  );
const waiting = () => all.filter((o) => o.status === "new");
const live = (o) => !["done", "cancelled"].includes(o.status);
const field = (key, title, value = "", attrs = "") =>
  `<label>${title}<input name="${key}" value="${esc(value)}" ${attrs}></label>`;
const toggle = (key, title, value) =>
  `<label class="row"><input type="checkbox" name="${key}" ${value ? "checked" : ""}>${title}</label>`;
const select = (key, title, list, value) =>
  `<label>${title}<select name="${key}">${list.map(([id, name]) => `<option value="${esc(id)}" ${String(id) === String(value) ? "selected" : ""}>${esc(name)}</option>`).join("")}</select></label>`;
const submit = (text = "Saqlash") =>
  `<button class="primary full" type="submit">${text}</button>`;
function signOut(broadcast) {
  clearInterval(clockTimer);
  for (const t of [menuTimer, listTimer, analyticsTimer]) clearTimeout(t);
  catalogLoad = null;
  catalogSeq++;
  reportSeq++;
  listSeq++;
  detailOrder = statsData = null;
  drawer(false);
  orderPage = pages.customers = pages.reviews = 1;
  version++;
  stopStream?.();
  stopStream = null;
  audio?.stop(broadcast);
  audio = null;
  all = [];
  catalog = null;
  page = "home";
  query = "";
  filter = "";
  closeSheet();
  dialog.replaceChildren();
  health(false);
  $("#panel").hidden = true;
  $("#content").innerHTML = "";
  $("#pending").innerHTML = "";
  delete $("#pending").dataset.ids;
  document.title = "Qaroqchi Pizza · Kirish";
  $("#login").innerHTML =
    `<form id="auth" class="box stack">${brand}<h2>Boshqaruv paneli</h2>${field("username", "Login", "", 'autocomplete="username" autocapitalize="none" spellcheck="false" required')}<label class="password-field">Parol<div class="password-wrap"><input name="password" type="password" autocomplete="current-password" required><button type="button" class="plain password-toggle" aria-label="Parolni ko‘rsatish">${icon("eye", 19)}</button></div></label>${submit("Kirish")}<a href="/">Menyuga qaytish</a></form>`;
  const passwordInput = $("[name=password]", $("#login"));
  const passwordToggle = $(".password-toggle", $("#login"));
  passwordToggle?.addEventListener("click", () => {
    const visible = passwordInput.type === "text";
    const { selectionStart, selectionEnd } = passwordInput;
    passwordInput.type = visible ? "password" : "text";
    passwordInput.setSelectionRange(selectionStart, selectionEnd);
    passwordToggle.innerHTML = icon(visible ? "eye" : "eye-off", 19);
    passwordToggle.setAttribute(
      "aria-label",
      visible ? "Parolni ko‘rsatish" : "Parolni yashirish",
    );
  });
}
function tools() {
  if (!audio) return;
  const { enabled, blocked, mute, volume } = audio.state();
  $("#tools").innerHTML =
    (!enabled || mute || !volume
      ? btn("enable", icon("volume-2", 17) + "Ovozni yoqish", "light")
      : "") +
    btn(
      "sound",
      icon(mute ? "volume-x" : "bell"),
      "round",
      "Bildirishnomalar",
    ) +
    btn("logout", icon("log-out"), "round", "Chiqish");
  $("#warning").innerHTML = blocked
    ? '<div class="warn">Ovoz bloklandi. ' +
      btn("enable", "Qayta urinish") +
      "</div>"
    : "";
}
function sound() {
  editor = "sound";
  sheet(soundForm());
}
function badges() {
  const count = waiting().length;
  $("#badge").hidden = !count;
  $("#badge").textContent = count;
  const unread = waiting()
    .map((o) => o.id)
    .join(",");
  if ($("#pending").dataset.ids !== unread) {
    $("#pending").dataset.ids = unread;
    $("#pending").innerHTML = count
      ? btn(
          "pending",
          icon("bell-ring") +
            count +
            " ta yangi buyurtma " +
            icon("arrow-right"),
          "gold grow",
        ) +
        btn(
          "advance:" + waiting().at(-1).id + ":accepted",
          "Buyurtmani qabul qilish · #" + esc(waiting().at(-1).order_number),
          "primary",
        )
      : "";
  }
  document.title =
    (count ? "(" + count + ") " : "") + tabs[page][0] + " · Qaroqchi Pizza";
}
function nav() {
  $("aside").innerHTML =
    brand +
    Object.entries(tabs)
      .map(([id, item]) => tab(id, item))
      .join("") +
    btn("sound", icon("volume-2") + "Bildirishnomalar", "bottom");
  for (const b of $$("aside button")) b.title = b.textContent;
  $("h1").textContent = tabs[page][0];
  tools();
  badges();
}
const local = localStamp;
function businessStatus(r) {
  return `<div id="business-status" role="status"><span class="tag ${r.reason ? "cancelled" : "done"}">${esc(reasonText(r) || "Restoran ochiq")}</span> <small>${esc(hoursText(r))} · Beruniy <time data-clock>${localStamp(serverNow()).slice(-5)}</time></small></div>`;
}
const elapsed = (t) =>
  Math.max(0, Math.floor((serverNow() - new Date(t)) / 60000)) + " daqiqa";
let currentLane = 0;
function board(list) {
  if (filter || query || orderPage !== 1) return cards(list);
  const lanes = [
    ["Yangi", ["new"]],
    ["Tayyorlanmoqda", ["accepted", "preparing", "ready"]],
    ["Yetkazilmoqda", ["delivering"]],
    ["Yakunlangan", ["done"]],
  ];
  const columns = lanes.map(([name, statuses], i) => {
    const rows = list.filter((o) => statuses.includes(o.status));
    if (i === 0) rows.sort((a, b) => a.id - b.id);
    return { name, rows };
  });
  return (
    '<nav class="lane-tabs">' +
    columns
      .map(({ name, rows }, i) =>
        btn(
          "lane:" + i,
          name + " " + rows.length,
          i === currentLane ? "primary" : "light",
        ),
      )
      .join("") +
    '</nav><div class="board">' +
    columns
      .map(
        ({ name, rows }, i) =>
          '<section class="lane ' +
          (i === currentLane ? "chosen" : "") +
          '"><h3>' +
          name +
          " · " +
          rows.length +
          "</h3>" +
          cards(rows) +
          "</section>",
      )
      .join("") +
    "</div>"
  );
}
function cards(list) {
  return (
    '<div class="ordergrid">' +
    (list
      .map((o) => {
        const next = steps(o)[steps(o).indexOf(o.status) + 1];
        return `<article data-order="${o.id}" class="box stack ${o.status === "new" ? "unread" : ""}"><div class="between"><h3>${btn("order-detail:" + o.id, "#" + o.order_number, "plain red")}</h3>${statusTag(o)}</div><div class="between"><small>${dateTime(o.created_at)}</small>${live(o) ? `<small data-time="${o.created_at}">${elapsed(o.created_at)}</small>` : ""}</div><div class="between"><b>${esc(o.customer_name)}</b><a class="red" href="tel:${esc(o.phone)}">${esc(o.phone)}</a></div>
 <div>${icon(o.mode === "pickup" ? "store" : "bike", 18)} ${o.mode === "pickup" ? "Olib ketish" : esc([o.address, o.entrance, o.apartment, o.landmark].filter(Boolean).join(" · "))} ${o.lat != null ? `<div class="directions"><small>${(+o.lat).toFixed(6)}, ${(+o.lng).toFixed(6)}</small>${["yandex", "google"].map((provider) => `<a class="red" target="_blank" rel="noopener" href="${esc(QaroqchiMaps.navigation(o.lat, o.lng, provider, catalog.restaurant))}">${provider === "google" ? "Google Maps" : "Yandex Maps"}</a>`).join("")}</div>` : ""}</div>${o.review ? `<p class="done rating">★ ${o.review.rating}/5 · ${esc(o.review.comment)}</p>` : ""}${o.comment ? "<p>" + esc(o.comment) + "</p>" : ""}${orderLines(o)}${o.cancel_reason ? '<p class="red">' + esc(o.cancel_reason) + "</p>" : ""}
 ${deadline(o)}${o.distance_meters ? "<small>Restorandan manzilgacha · " + km(o.distance_meters) + "</small>" : ""}${btn("receipt:" + o.id, "Chek chiqarish", "light full")}
 ${live(o) ? `<div class="row">${btn("reject:" + o.id, icon("x", 18), "light", "Bekor qilish")}${btn("advance:" + o.id + ":" + next, { accepted: "Buyurtmani qabul qilish", preparing: "Tayyorlashni boshlash", ready: "Tayyor", delivering: "Yetkazishga berish", done: "Yakunlash" }[next], "primary grow")}</div>` : ""}</article>`;
      })
      .join("") || '<p class="box">Buyurtma yo‘q</p>') +
    "</div>"
  );
}
function ordersView() {
  return `<div class="between"><h2>Buyurtmalar va tarix</h2>${btn("filters", "Filtrlar", "light")}</div>
 <div class="row filters" id="search"><input maxlength="90" id="query" aria-label="Qidirish" placeholder="Raqam, ism yoki telefon" value="${esc(query)}">${select("filter", "Holat", [["", "Barchasi"], ["active", "Faol"], ...Object.entries({ ...labels, done: "Yakunlangan" }).filter(([k]) => k !== "rejected")], filter)}${select(
   "mode",
   "Usul",
   [
     ["", "Barchasi"],
     ["pickup", "Olib ketish"],
     ["delivery", "Yetkazish"],
   ],
   "",
 )}${select(
   "payment",
   "To‘lov",
   [
     ["", "Barchasi"],
     ["naqd", "Naqd pul"],
   ],
   "",
 )}${dates()}</div><section id="list">${filter || query || orderPage !== 1 ? "Yuklanmoqda…" : board(all)}</section>`;
}
function menuView() {
  const { categories, products } = catalog;
  const list = products.filter(
    (p) =>
      !!p.is_active !== showArchive &&
      (!productsFilter || p.category_id === productsFilter),
  );
  return `<div class="row filters">${btn("edit:0", icon("plus", 17) + "Taom", "primary")}${btn("categories", "Toifalar", "boxbtn")}${btn("archived", showArchive ? "Menyu" : "Arxiv", "boxbtn")}${select("catfilter", "", [[0, "Barcha toifalar"], ...categories.map((c) => [c.id, c.name])], productsFilter)}</div><input id="product-query" placeholder="Mahsulot qidirish" aria-label="Mahsulot qidirish" value="${esc(searchProduct)}"><div class="box menuitems">${list.map((p) => `<div class="entry">${photo(p)}<div class="grow"><b>${esc(p.name)}</b><p>${p.sizes.map((s) => esc(s.label) + " · " + money(s.price)).join(" / ") || "Narx so‘raladi"}</p>${!p.is_available ? '<small class="red">' + (p.stop_until ? dateTime(p.stop_until) + " gacha" : "To‘xtatilgan") + "</small>" : ""}</div><div class="row">${showArchive ? "" : btn("stop:" + p.id, p.is_available ? "To‘xtatish" : "Yoqish", p.is_available ? "light" : "done") + btn("edit:" + p.id, icon("pen-line", 18), "", "Tahrirlash")}${btn("archive:" + p.id, icon(showArchive ? "rotate-ccw" : "archive", 18), "", showArchive ? "Tiklash" : "Arxivlash")}</div></div>`).join("") || "Hozircha bo‘sh"}</div>`;
}
const fileField = () =>
  '<label>Rasm · JPG, PNG, WebP (6 MB gacha)<input name="file" type="file" accept="image/jpeg,image/png,image/webp"></label>';
const sizeLine = (s = {}) =>
  `<div class="row variant" data-id="${s.id || 0}">${field("label", "O‘lcham", s.label || "Oddiy", 'required maxlength="32"')}${field("price", "Narx, so‘m", s.price, 'type="number" min="1" max="10000000" required')}${btn("drop", icon("x", 16), "plain", "Olib tashlash")}</div>`;
const getProduct = (id) => catalog.products.find((p) => p.id === +id);
function productForm(id) {
  const p = getProduct(id) || {};
  sheet(
    `<form id="product" data-id="${id}" class="stack"><h2>${p.id ? "Taomni tahrirlash" : "Yangi taom"}</h2>${field("name", "Nomi", p.name, 'maxlength="80" required')}${select(
      "category_id",
      "Toifa",
      catalog.categories.map((c) => [c.id, c.name]),
      p.category_id || productsFilter,
    )}${field("ingredients", "Tarkibi", p.ingredients, 'maxlength="500"')}${field("description", "Tavsif", p.description, 'maxlength="500"')}${field("sort_order", "Tartib", p.sort_order ?? 100, 'type="number" min="0" max="100000" required')}${fileField()}${toggle("active", "Menyuda ko‘rsatish", p.is_active ?? true)}<small>Saqlangach, mijozlarga ko‘rinadi.</small>${comboFields(p)}${toggle("featured", "Kapitan tanlovi", p.is_featured)}<div id="sizes" class="stack">${(p.sizes || [{}]).map(sizeLine).join("")}</div>${btn("addsize", "O‘lcham qo‘shish")}<small>O‘lcham bo‘lmasa, narx telefon orqali so‘raladi.</small>${submit()}</form>`,
  );
}
function categories() {
  sheet(
    `<div class="stack"><h2>Toifalar</h2>${[...catalog.categories, { id: 0 }].map((c) => `<form class="row category" data-id="${c.id}"><input name="name" aria-label="Toifa" required maxlength="40" placeholder="Yangi toifa" value="${esc(c.name)}"><button class="light" aria-label="Saqlash">${icon(c.id ? "check" : "plus")}</button>${c.id ? btn("deletecat:" + c.id, icon("trash-2", 17), "plain", "Olib tashlash") : ""}</form>`).join("")}</div>`,
  );
}
const periods = [
  [30, "30 daqiqa"],
  [60, "1 soat"],
  ["today", "Kun oxirigacha"],
  ["tomorrow", "Ertangi ochilishgacha"],
];
function settingsView() {
  const r = catalog.restaurant;
  const timer = (k, label) =>
    select(
      k,
      label,
      [
        ["keep", r[k] > serverNow() ? dateTime(r[k]) + " gacha" : "O‘chiq"],
        [0, "Tugatish"],
        ...periods,
      ],
      "keep",
    );
  const num = (k, label, max = 10000000) =>
    field(k, label, r[k], `type="number" min="0" max="${max}" required`);
  return `<form id="settings" class="stack"><div class="box stack"><h3>Buyurtma qabul qilish</h3>${businessStatus(r)}${toggle("open", "Buyurtmalarni qabul qilish", r.open)}<small>Vaqtincha to‘xtatish uchun o‘chiring. Qayta boshlash uchun yoqing va tanaffusni tugating.</small>${toggle("automatic", "Ish vaqti bo‘yicha avtomatik qabul qilish", r.automatic)}<div class="row hours">${field("start", "Ochilish", r.start, 'type="time"')}${field("end", "Yopilish", r.end, 'type="time"')}</div><small>Beruniy · Asia/Tashkent. Tun yarmidan o‘tishi mumkin. Teng vaqtlar kun-u tun ishlashni bildiradi. Avtomatik rejim o‘chiq bo‘lsa, jadval qabulni cheklamaydi.</small>${timer("pause", "Tanaffus")}${num("prep", "Tayyorlash vaqti (daqiqa)", 360)}${timer("busy", "Tig‘iz vaqt")}${num("extra", "Tig‘iz vaqtda qo‘shimcha daqiqa", 360)}</div>
 <div class="box stack"><h3>Yetkazish va aloqa</h3>${field("name", "Restoran nomi", r.name, 'required maxlength="80"')}${num("minimum", "Eng kam buyurtma")}${num("deliveryMinutes", "Yetkazish vaqti (daqiqa)", 360)}${toggle("delivery", "Yetkazib berish", r.delivery)}${toggle("pickup", "Olib ketish", r.pickup)}${num("fee", "Boshlang‘ich haq")}${num("perKm", "Bir kilometr narxi")}${num("maxMeters", "Eng uzoq masofa (metr, 0 — cheksiz)")}${num("rounding", "Yuqoriga yaxlitlash (so‘m)")}${tariffs(r.tiers)}${num("free", "Bepul yetkazish chegarasi (0 — o‘chiq)")}${field("phones", "Telefonlar (vergul bilan)", r.phones.join(", "))}${field("address", "Manzil", r.address)}${field("restaurantLat", "Restoran kengligi", r.restaurantLat, 'type="number" step="any"')}${field("restaurantLng", "Restoran uzunligi", r.restaurantLng, 'type="number" step="any"')}${field("mapUrl", "Google Maps havolasi", r.mapUrl, 'type="url" maxlength="1000"')}${field("telegram", "Telegram", r.telegram)}${field("instagram", "Instagram", r.instagram)}${btn("menu-qr", icon("qr-code") + "Menyu QR-kodi")}</div>${submit()}</form><div class="box" id="alarm">${soundForm()}</div>
 <form class="box stack" id="change-password"><h3>Admin parolini o‘zgartirish</h3>
 ${field("current", "Hozirgi parol", "", 'type="password" autocomplete="current-password" maxlength="256" required')}
 ${field("password", "Yangi parol", "", 'type="password" autocomplete="new-password" minlength="12" maxlength="256" required')}
 ${field("repeat", "Yangi parolni takrorlang", "", 'type="password" autocomplete="new-password" minlength="12" maxlength="256" required')}
 <small>Kamida 12 ta belgi kiriting. Saqlagach, barcha qurilmalarda qayta kirish kerak bo‘ladi.</small>${submit("Parolni o‘zgartirish")}</form>`;
}
function bannerLine(b = {}) {
  return `<div class="box stack banner" data-image="${esc(b.image)}">${field("title", "Sarlavha", b.title, 'required maxlength="48"')}${field("subtitle", "Izoh", b.subtitle, 'maxlength="90"')}${select(
    "product",
    "Taom",
    catalog.products.filter((p) => p.is_active).map((p) => [p.id, p.name]),
    b.product,
  )}${fileField()}${btn("drop", "Olib tashlash", "light")}</div>`;
}
function promoForm(id) {
  const p = catalog.promos.find((c) => c.id === +id) || {};
  const productOptions = catalog.products
    .filter(
      (x) =>
        x.is_active || JSON.parse(p.scope_product_ids || "[]").includes(x.id),
    )
    .map(
      (x) =>
        `<option value="${x.id}" ${JSON.parse(p.scope_product_ids || "[]").includes(x.id) ? "selected" : ""}>${esc(x.name)}</option>`,
    )
    .join("");
  const categoryOptions = catalog.categories
    .map(
      (x) =>
        `<option value="${x.id}" ${JSON.parse(p.scope_category_ids || "[]").includes(x.id) ? "selected" : ""}>${esc(x.name)}</option>`,
    )
    .join("");
  const localDate = (v) =>
    v
      ? new Date(v)
          .toLocaleString("sv-SE", { timeZone: "Asia/Tashkent" })
          .replace(" ", "T")
          .slice(0, 16)
      : "";
  sheet(
    `<form id="promo" class="stack" data-id="${id}"><h2>${p.id ? "Kampaniyani tahrirlash" : "Yangi kampaniya"}</h2><div class="row"><label class="grow">Kod<input name="code" ${p.id ? "readonly" : ""} value="${esc(p.code || "")}" maxlength="24" required></label>${p.id ? "" : btn("generate-code", "Tasodifiy kod", "light")}</div>${field("title", "Promokampaniya sarlavhasi", p.title || "", 'maxlength="100"')}${field("description", "Tavsif", p.description || "", 'maxlength="500"')}${select(
      "type",
      "Chegirma turi",
      [
        ["percent", "Foiz"],
        ["fixed", "So‘m chegirma"],
        ["free_delivery", "Bepul yetkazish"],
      ],
      p.type || "percent",
    )}${field("value", "Chegirma miqdori", p.value ?? "", 'type="number" min="0" max="10000000" required')}${field("max_discount", "Maksimal chegirma (0 — cheksiz)", p.max_discount || 0, 'type="number" min="0" max="10000000" required')}${field("minimum", "Minimal buyurtma summasi", p.min_subtotal || 0, 'type="number" min="0" required')}<div class="row">${field("starts_at", "Boshlanish · Toshkent", localDate(p.starts_at), 'type="datetime-local"')}${field("expires_at", "Tugash · Toshkent", localDate(p.expires_at), 'type="datetime-local"')}</div><div class="row">${field("max_uses", "Jami limit (0 — cheksiz)", p.max_uses || 0, 'type="number" min="0" required')}${field("per_customer_limit", "Har bir telefon raqamiga", 1, 'type="number" readonly')}</div><label>Mahsulotlar bo‘yicha cheklash<select name="scope_products" multiple size="4">${productOptions}</select></label><label>Toifalar bo‘yicha cheklash<select name="scope_categories" multiple size="3">${categoryOptions}</select></label><label>Aksiya rasmi<input type="file" name="file" accept="image/png,image/webp,image/jpeg"></label>${toggle("public_announcement", "Sayt va ilovada ko‘rsatish", p.public_announcement ?? true)}${toggle("announce", "Yangi aksiya haqida xabar berish", p.announce ?? true)}${select(
      "state",
      "Nashr holati",
      [
        ["draft", "Qoralama"],
        ["active", "Faol / rejalashtirilgan"],
        ["paused", "To‘xtatilgan"],
      ],
      !p.is_active ? "draft" : p.paused ? "paused" : "active",
    )}<article id="campaign-preview"></article>${submit()}</form>`,
  );
  const f = $("#promo"),
    v = f.elements;
  function preview() {
    const free = v.type.value === "free_delivery",
      percent = v.type.value === "percent";
    v.value.disabled = free;
    v.value.min = free ? 0 : 1;
    v.value.max = percent ? 100 : 10000000;
    const img = $(".file-preview", f)?.src || p.banner || "/assets/logo.webp";
    $("#campaign-preview").innerHTML =
      `<img alt="" src="${esc(img)}"><strong>${free ? "Yetkazish bepul" : percent ? esc(v.value.value) + "%" : money(v.value.value)}</strong><h3>${esc(v.title.value || v.code.value)}</h3><p>${esc(v.description.value)}</p><small>${esc(v.code.value)} · Min. ${money(v.minimum.value)}</small>`;
  }
  f.oninput = preview;
  preview();
}
function promoCard(c, status) {
  const [label, cls] = status(c);
  const offer =
    c.type === "percent"
      ? c.value + "%"
      : c.type === "fixed"
        ? money(c.value)
        : "Bepul yetkazish";
  return `<article class="box promo-row"><div class="between"><div><b>${esc(c.code)}</b><small>${esc(c.title || "Kampaniya")}</small></div><span class="tag ${cls}">${label}</span></div><p>${offer} · ${c.used_count}${c.max_uses ? "/" + c.max_uses : ""} marta · minimum ${money(c.min_subtotal)}</p><small>${c.public_announcement ? "Ommaviy" : "Maxfiy"} · Qoldiq ${c.max_uses ? Math.max(0, c.max_uses - c.used_count) : "∞"} · Yakunlangan ${c.metrics.completed || 0} · Bekor ${c.metrics.cancelled || 0} · Mijozlar ${c.metrics.customers || 0}</small><p>Chegirma ${money(c.metrics.savings || 0)} · Savdo ${money(c.metrics.revenue || 0)} · O‘rtacha ${money(Math.round(c.metrics.revenue / c.metrics.completed) || 0)}</p><div class="row">${btn("history:" + c.id, "Tarix", "light")}${c.archived ? "" : btn("code:" + c.id, icon("pen-line", 16) + "Tahrirlash", "light")}${btn("duplicate:" + c.id, "Nusxalash", "plain")}${c.archived ? "" : btn("pause:" + c.id, c.paused || !c.is_active ? "Yoqish" : "To‘xtatish", "plain")}${c.archived ? "" : btn("promo-archive:" + c.id, "Arxiv", "plain red")}</div></article>`;
}
function promos() {
  const status = (p) => {
    const now = serverNow();
    if (p.archived) return ["Arxiv", "cancelled"];
    if (!p.is_active) return ["Qoralama", "accepted"];
    if (p.paused) return ["To‘xtatilgan", "cancelled"];
    if (p.starts_at && Date.parse(p.starts_at) > now)
      return ["Rejalashtirilgan", "accepted"];
    if (p.expires_at && Date.parse(p.expires_at) <= now)
      return ["Muddati tugagan", "cancelled"];
    if (p.max_uses && p.used_count >= p.max_uses)
      return ["Limit tugagan", "cancelled"];
    return ["Faol", "done"];
  };
  const a = catalog.analytics || {};
  const cardsMarkup =
    catalog.promos.map((p) => promoCard(p, status)).join("") ||
    '<p class="box">Hozircha kampaniya yo‘q.</p>';
  return `<div class="between"><div><h2>Promokodlar</h2><p>Asia/Tashkent vaqti bilan kampaniyalarni boshqaring.</p></div>${btn("code:0", icon("plus", 17) + "Kampaniya qo‘shish", "primary")}</div><div class="metrics promo-metrics"><div class="box"><span>Jami kodlar</span><strong>${a.total || 0}</strong></div><div class="box"><span>Faol kampaniyalar</span><strong>${a.active || 0}</strong></div><div class="box"><span>Foydalanishlar</span><strong>${a.redemptions || 0}</strong></div><div class="box"><span>Berilgan chegirma</span><strong>${money(a.discounts || 0)}</strong></div><div class="box"><span>Aksiyali savdo</span><strong>${money(a.revenue || 0)}</strong></div></div><div class="stack" id="promo-list">${cardsMarkup}</div><h2>Ommaviy bannerlar</h2><form id="promos" class="stack"><p>Rasm tanlanmasa, taom surati ishlatiladi.</p><div id="banners" class="stack">${catalog.restaurant.banners.map(bannerLine).join("")}</div>${btn("addbanner", "Banner qo‘shish", "boxbtn")}${submit()}</form>`;
}
function customerRows(customers) {
  return (
    customers
      .map(
        (c) =>
          `<article class="box stack"><div class="between"><h3> #${c.id} · ${esc(c.name || "Nomsiz mijoz")}</h3><span class="tag done">${c.completed_orders > 1 ? "Qaytgan" : "Tasdiqlangan"}</span></div><a class="red" href="tel:${esc(c.phone)}">${esc(c.phone)}</a><p>Jami ${c.total_orders} · ${c.completed_orders} ta yakunlangan buyurtma · ${money(c.total_spent)}</p><small>O‘rtacha chek · ${c.completed_orders ? money(Math.round(c.total_spent / c.completed_orders)) : "—"}</small><small>Ro‘yxatdan o‘tgan: ${dateTime(c.created_at)}${c.last_order_at ? " · Oxirgi buyurtma: " + dateTime(c.last_order_at) : ""}</small>${btn("customer-history:" + c.id, "Buyurtmalar tarixi", "light")}${btn("revoke:" + c.id, "Sessiyalarni tugatish", "plain red")}</article>`,
      )
      .join("") || '<p class="box">Mijoz topilmadi.</p>'
  );
}
function draw() {
  nav();
  $("#content").innerHTML = {
    home: dashboard,
    orders: ordersView,
    settings: settingsView,
    archive: archivePage,
    android: androidPage,
    menu: menuView,
    promo: promos,
    customers: customerView,
    categories: categoryView,
    reviews: reviewView,
    business: businessPage,
    reports: reportsView,
  }[page]();
  if (page === "business") businessView().catch(failure);
  if (page === "archive") loadArchive().catch(failure);
  if (page === "android") loadAndroid().catch(failure);
  drawer(false);
  if ($("#chart")) report();
  if (page === "menu") filterProducts();
  if (
    page === "customers" ||
    page === "reviews" ||
    (page === "orders" && orderFilters())
  )
    loadList();
}
function go(id) {
  orderPage = pages.customers = pages.reviews = 1;
  page = id;
  draw();
  window.scrollTo(0, 0);
}
async function change(body) {
  await api("admin/catalog", body);
  await updateCatalog(true);
}
actions(async (a, x, y, b) => {
  if (a === "tab") {
    go(x);
    if (x === "promo") await updateCatalog();
  }
  if (a === "group") {
    productsFilter = +x;
    showArchive = false;
    searchProduct = "";
    go("menu");
  }
  if (a === "sidebar") {
    if (!smallScreen.matches) document.body.classList.toggle("narrow");
    drawer(!document.body.classList.contains("drawer-open"));
  }
  if (a === "page") {
    if (page === "orders") orderPage = +x;
    else pages[page] = +x;
    await loadList();
    $("#search")?.scrollIntoView();
  }
  if (a === "add-tier") {
    if ($$(".tier").length >= 30)
      return toast("30 tagacha tarif qo‘shish mumkin");
    $("#tiers").insertAdjacentHTML(
      "beforeend",
      tierRow({ base: catalog.restaurant.fee, rate: catalog.restaurant.perKm }),
    );
    $("#tiers .tier:last-child input").focus();
  }
  if (a === "remove-tier") b.closest(".tier").remove();
  if (a === "filters") $("#search").classList.toggle("show-filters");
  if (a === "lane") {
    currentLane = +x;
    $("#list").innerHTML = board(all);
  }
  if (a === "ack") {
    await api("admin/orders/" + x + "/seen", {});
    await refresh();
  }
  if (a === "estimate") {
    await api("admin/orders/" + x + "/estimate", {
      prep: Number($("#prep").value),
      travel: Number($("#travel")?.value || 0),
    });
    toast("Vaqt yangilandi");
    await refresh();
  }
  if (a === "receipt" || a === "print")
    return receipt(await api("admin/orders/" + (x || detailOrder.id)));
  if (a === "print-now") {
    await Promise.all(
      [...dialog.querySelectorAll("img")].map((img) => img.decode()),
    );
    window.print();
  }
  if (a === "history") {
    const list = await api("admin/redemptions/" + x);
    sheet(
      `<div class="stack"><h2>Promokod tarixi</h2>${list.map((o) => `<article class="box stack"><div class="between"><b>#${esc(o.order_number)}</b>${statusTag(o)}</div><small>${dateTime(o.created_at)}</small><span>Chegirma · ${money(o.amount)}</span><b>Jami · ${money(o.total)}</b></article>`).join("") || "<p>Hali ishlatilmagan</p>"}</div>`,
    );
  }
  if (a === "customer-history")
    sheet(
      `<div class="stack"><h2>Buyurtmalar tarixi</h2>${
        (await api("admin/orders?customer=" + x))
          .map(
            (o) =>
              `<article class="box stack"><div class="between"><b>#${esc(o.order_number)}</b>${statusTag(o)}</div><small>${dateTime(o.created_at)}</small>${orderLines(o)}</article>`,
          )
          .join("") || "<p>Buyurtma yo‘q</p>"
      }</div>`,
    );
  if (
    a === "revoke" &&
    (await ask("Mijozning barcha sessiyalari tugatilsinmi?", "Ha, tugatish"))
  ) {
    await api("admin/customers/" + x + "/revoke", {});
    toast("Sessiyalar tugatildi");
  }
  if (a === "menu-qr")
    sheet(
      '<div class="stack"><h2>Menyu QR-kodi</h2><img class="qr" src="/api/admin/menu-qr.svg" alt="Menyu QR-kodi"><small>Mahalliy manzil faqat shu qurilmada ishlaydi. Chop etishdan oldin sayt manzilini tekshiring.</small><a class="btn primary" download="qaroqchi-menyu.svg" href="/api/admin/menu-qr.svg">Yuklab olish</a></div>',
    );
  if (a === "logout") {
    await api("admin/logout", {});
    signOut(true);
  }
  if (a === "enable" || a === "test") {
    await audio.enable(a === "test");
    if (dialog.open && editor === "sound") sound();
    if ($("#alarm")) $("#alarm").innerHTML = soundForm();
  }
  if (a === "mute") {
    const { volume, mute } = audio.state();
    audio.prefs(volume, !mute);
    if (dialog.open) sound();
    if ($("#alarm")) $("#alarm").innerHTML = soundForm();
  }
  if (a === "sound") {
    drawer(false);
    sound();
  }
  if (a === "pending") {
    currentLane = 0;
    filter = "";
    query = "";
    go("orders");
  }
  if (a === "order-detail") {
    const order = (detailOrder = await api("admin/orders/" + x));
    editor = "order";
    sheet(
      `<div class="stack order-detail"><div class="between"><h2>#${esc(order.order_number)}</h2>${statusTag(order)}</div><p>${esc(order.customer_name)} · <a class="red" href="tel:${esc(order.phone)}">${esc(order.phone)}</a></p><small>${dateTime(order.created_at)} · ${money(order.total)}</small><p>${order.mode === "pickup" ? "Olib ketish" : "Yetkazish"}${order.distance_meters ? " · " + km(order.distance_meters) : ""}</p>${order.mode === "pickup" && order.comment ? "<p>" + esc(order.comment) + "</p>" : ""}${order.mode === "delivery" ? `<div class="box stack"><b>Manzil</b><span>${esc([order.address, order.entrance && "Kirish joyi " + order.entrance, order.apartment && "Xonadon " + order.apartment, order.landmark && "Mo‘ljal — " + order.landmark].filter(Boolean).join(" · "))}</span>${order.lat != null ? `<small>${Number(order.lat)}, ${Number(order.lng)}</small><div id="delivery-map"></div><a class="btn primary" href="${esc(QaroqchiMaps.navigation(order.lat, order.lng, "google", catalog.restaurant))}&amp;dir_action=navigate" target="_blank" rel="noopener">Yo‘lga chiqish</a><div class="row" style="flex-wrap:wrap">${btn("copy-address:" + order.id, "Manzilni nusxalash", "light")}${["google", "yandex"].map((provider) => `<a class="btn light" target="_blank" rel="noopener" href="${esc(QaroqchiMaps.navigation(order.lat, order.lng, provider, catalog.restaurant))}">${provider === "google" ? "Google Maps" : "Yandex Maps"}</a>`).join("")}</div>` : ""}${order.comment ? `<small>Izoh: ${esc(order.comment)}</small>` : ""}</div>` : ""}<div class="stack">${orderLines(order)}</div>${orderActions(order)}</div>`,
      "drawer",
    );
    if ($("#delivery-map")) {
      const map = QaroqchiMaps.mount($("#delivery-map"), {
        coords: [order.lng, order.lat],
      });
      dialog.addEventListener("close", () => map.destroy(), { once: true });
    }
  }
  if (a === "copy-address") {
    const order = detailOrder;
    if (order) {
      try {
        await navigator.clipboard.writeText(
          [order.address, order.apartment, order.landmark]
            .filter(Boolean)
            .join(" · "),
        );
        toast("Manzil nusxalandi");
      } catch {
        toast("Manzilni qo‘lda nusxalang");
      }
    }
  }
  if (a === "advance") {
    if (b.disabled) return;
    b.disabled = true;
    try {
      await api("admin/orders/" + x, { status: y });
    } finally {
      b.disabled = false;
    }
    if ($(".order-detail", dialog)) closeSheet();
    if (!$("#health").classList.contains("up")) await delta({ id: +x });
  }
  if (a === "reject")
    sheet(
      `<form id="reject" data-id="${x}" class="stack"><h2>Bekor qilish</h2>${field("reason", "Sabab", "", 'required maxlength="200"')}${submit("Tasdiqlash")}</form>`,
    );
  if (a === "archived") {
    showArchive = !showArchive;
    draw();
  }
  if (
    a === "archive" &&
    (await ask(
      showArchive ? "Taom tiklansinmi?" : "Arxivga olinsinmi?",
      showArchive ? "Tiklash" : "Arxivlash",
    ))
  )
    await change({ action: "archive", id: +x });
  if (a === "stop") {
    if (!getProduct(x).is_available)
      await change({ action: "stop", id: +x, period: 0 });
    else
      sheet(
        `<form id="stop" class="stack" data-id="${x}"><h2>Taomni to‘xtatish</h2>${select("period", "Muddat", [...periods, ["manual", "Qo‘lda yoqilguncha"]], 30)}${submit()}</form>`,
      );
  }
  if (a === "code") promoForm(x);
  if (a === "generate-code") {
    const input = $("[name=code]", dialog);
    if (input)
      input.value =
        "PIZZA" +
        crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
  }
  if (a === "duplicate") {
    sheet(
      '<form id="dup-code" class="stack" data-id="' +
        Number(x) +
        '">' +
        field(
          "code",
          "Yangi kod",
          "PIZZA" +
            crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase(),
          "required maxlength=24",
        ) +
        submit() +
        "</form>",
    );
  }
  if (
    a === "pause" ||
    (a === "promo-archive" &&
      (await ask("Promokod arxivlansinmi?", "Arxivlash")))
  ) {
    await change({
      action: a === "pause" ? "promo-pause" : "promo-archive",
      id: +x,
    });
  }
  if (
    a === "delete-combo" &&
    (await ask("To‘plam o‘chirilsinmi?", "O‘chirish"))
  ) {
    await change({ action: "delete-combo", id: +x });
    closeSheet();
  }
  if (a === "edit") productForm(x);
  if (a === "categories") categories();
  if (
    a === "deletecat" &&
    (await ask("Bo‘sh toifa arxivlansinmi?", "Arxivlash"))
  ) {
    await api("admin/archive", {
      action: "archive",
      kind: "categories",
      ids: [+x],
    });
    await updateCatalog(true);
    categories();
  }
  if (a === "drop") b.parentElement.remove();
  if (a === "addsize") $("#sizes").insertAdjacentHTML("beforeend", sizeLine());
  if (a === "addbanner")
    $("#banners").insertAdjacentHTML("beforeend", bannerLine());
});
document.addEventListener("input", (e) => {
  const f = e.target;
  if (f.form?.id === "settings") f.dataset.dirty = "1";
  if (f.id === "query") {
    query = f.value;
    searchList();
  }
  if (f.id === "product-query") {
    searchProduct = f.value;
    filterProducts();
  }
  if (f.id === "customer-query") searchList();
  if (f.name === "volume") {
    audio.prefs(+f.value, audio.state().mute);
    f.parentElement.querySelector("output").textContent = f.value + "%";
  }
});
document.addEventListener("change", (e) => {
  if (e.target.name === "tone") {
    const { volume, mute } = audio.state();
    audio.prefs(volume, mute, e.target.value);
  }
  if (e.target.name === "file" && e.target.files?.[0]) {
    const file = e.target.files[0];
    if (
      !/^image\/(jpeg|png|webp)$/.test(file.type) ||
      file.size > 6 * 1024 * 1024
    )
      return toast("JPG, PNG yoki WebP rasm 6 MB gacha bo‘lishi kerak");
    const reader = new FileReader();
    reader.onload = () => {
      let preview = e.target.parentElement.querySelector(".file-preview");
      if (!preview) {
        preview = document.createElement("img");
        preview.className = "file-preview";
        e.target.parentElement.append(preview);
      }
      preview.src = reader.result;
      preview.alt = "Rasm ko‘rinishi";
      e.target.form?.oninput?.();
    };
    reader.readAsDataURL(file);
  }
  if (e.target.name === "filter") {
    filter = e.target.value;
    searchList();
  }
  if (e.target.name === "catfilter") {
    productsFilter = +e.target.value;
    draw();
  }
});
const duration = (v) => (/^\d+$/.test(v) ? +v : v);
async function picture(root, current) {
  const file = $("[name=file]", root).files[0];
  return file ? (await api("admin/upload", file)).image : current;
}
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target,
    id = +f.dataset.id,
    v = Object.fromEntries(new FormData(f)),
    button = e.submitter;
  if (button) button.disabled = true;
  try {
    if (f.id === "change-password") {
      if (v.password !== v.repeat) return toast("Yangi parollar mos kelmadi");
      await api("admin/password", { current: v.current, password: v.password });
      signOut(true);
      return toast("Parol o‘zgardi. Yangi parol bilan kiring");
    }
    if (f.id === "auth") {
      await api("admin/login", { ...v, username: v.username.trim() });
      return await refresh(true);
    }
    if (f.id === "dup-code")
      await change({ action: "promo-duplicate", id, code: v.code });
    if (f.id === "product") {
      const sizes = $$(".variant", f).map((el) => ({
        id: +el.dataset.id,
        label: $("[name=label]", el).value,
        price: +$("[name=price]", el).value,
      }));
      await change({
        action: "product",
        bundle: v.bundle
          ? {
              from: v.bundle_from,
              to: v.bundle_to,
              parts: Object.entries(v)
                .filter(([k, n]) => k.startsWith("part_") && +n)
                .map(([k, n]) => ({ sizeId: +k.slice(5), qty: +n })),
            }
          : undefined,
        id,
        name: v.name,
        category_id: +v.category_id,
        description: v.description,
        ingredients: v.ingredients,
        is_active: !!v.active,
        is_featured: !!v.featured,
        sort_order: +v.sort_order,
        image: await picture(f, getProduct(id)?.image),
        sizes,
      });
    }
    if (f.classList.contains("category")) {
      await change({ action: "category", id, name: v.name });
      return categories();
    }
    if (f.id === "stop")
      await change({ action: "stop", id, period: duration(v.period) });
    if (f.id === "reject") {
      await api("admin/orders/" + id, {
        status: "cancelled",
        reason: v.reason,
      });
      if (!$("#health").classList.contains("up")) await delta({ id });
    }
    if (f.id === "settings") {
      for (const k of ["open", "automatic", "delivery", "pickup"])
        v[k] = !!v[k];
      for (const k of [
        "fee",
        "free",
        "prep",
        "extra",
        "minimum",
        "deliveryMinutes",
        "perKm",
        "maxMeters",
        "rounding",
      ])
        v[k] = Number(v[k]);
      for (const key of ["restaurantLat", "restaurantLng"])
        v[key] = v[key] === "" ? null : Number(v[key]);
      v.tiers = $$(".tier", f).map((row) => ({
        until: +$(".until", row).value,
        base: +$(".base", row).value,
        rate: +$(".rate", row).value,
        blocked: $(".blocked", row).checked,
      }));
      v.phones = v.phones
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      await api("admin/settings", {
        ...v,
        pause: duration(v.pause),
        busy: duration(v.busy),
      });
      await updateCatalog();
      draw();
    }
    if (f.id === "promo") {
      const selectedProducts = [
        ...$('[name="scope_products"]', f).selectedOptions,
      ].map((x) => +x.value);
      const selectedCategories = [
        ...$('[name="scope_categories"]', f).selectedOptions,
      ].map((x) => +x.value);
      await change({
        action: "promo",
        id,
        code: v.code,
        type: v.type,
        value: +v.value,
        minimum: +v.minimum,
        max_discount: +v.max_discount,
        starts_at: v.starts_at,
        expires_at: v.expires_at,
        max_uses: +v.max_uses,
        per_customer_limit: 1,
        scope_product_ids: selectedProducts,
        scope_category_ids: selectedCategories,
        title: v.title,
        description: v.description,
        public_announcement: !!v.public_announcement,
        announce: !!v.announce,
        banner: await picture(
          f,
          catalog.promos.find((p) => p.id === id)?.banner || "",
        ),
        paused: v.state === "paused",
        active: v.state !== "draft",
      });
      draw();
    }
    if (f.id === "promos") {
      const banners = [];
      for (const el of $$(".banner"))
        banners.push({
          title: $("[name=title]", el).value,
          subtitle: $("[name=subtitle]", el).value,
          product: +$("[name=product]", el).value,
          image: await picture(el, el.dataset.image),
        });
      await change({ action: "banners", banners });
      draw();
    }
    closeSheet();
    toast("Saqlandi");
  } catch (err) {
    failure(err);
    if (!err.status) console.error(err);
  } finally {
    if (button) button.disabled = false;
  }
});
function updateTimers() {
  for (const el of document.querySelectorAll("[data-time]"))
    el.textContent = elapsed(el.dataset.time);
}
refresh();

function tierRow(t) {
  const number = (field, title, value, max) =>
    "<label>" +
    title +
    '<input required class="' +
    field +
    '" type="number" min="' +
    (field === "until" ? 1 : 0) +
    '" max="' +
    max +
    '" value="' +
    esc(value) +
    '"></label>';
  return (
    '<div class="tier">' +
    number("until", "Masofa (metrgacha)", t.until, 1000000) +
    number("base", "Boshlang‘ich haq", t.base, 10000000) +
    number("rate", "Bir kilometr narxi", t.rate, 1000000) +
    '<label><input type="checkbox" class="blocked" ' +
    (t.blocked ? "checked" : "") +
    "> Bu oraliqda yetkazilmaydi</label>" +
    btn("remove-tier", "Olib tashlash", "plain red") +
    "</div>"
  );
}
function tariffs(rows) {
  return (
    '<details><summary>Masofa bo‘yicha tariflar</summary><p>Masofalarni kichikdan kattaga kiriting. Oxirgi chegaradan keyin asosiy tarif amal qiladi.</p><div id="tiers">' +
    rows.map(tierRow).join("") +
    "</div>" +
    btn("add-tier", "Tarif qo‘shish", "light") +
    "</details>"
  );
}
function receipt(o) {
  const r = catalog.restaurant;
  const format = ["58", "80", "A4"].includes(read("paper", "80"))
    ? read("paper", "80")
    : "80";
  const line = (label, value) =>
    '<div class="between"><span>' +
    esc(label) +
    "</span><b>" +
    esc(value) +
    "</b></div>";
  const content = `<article class="receipt" data-paper="${format}"><header><img src="/assets/logo.webp" width="60" alt=""><h3>${esc(r.name)}</h3>${esc(r.address)}<br>${esc(r.phones[0])}<h2>#${esc(o.order_number)}</h2>${localStamp(o.created_at)}</header>
 <p>${esc(o.customer_name)}<br>${esc(o.phone)}<br>${o.mode === "pickup" ? "Olib ketish" : esc([o.address, o.entrance, o.apartment, o.landmark].filter(Boolean).join(" · "))}${o.distance_meters ? " · " + km(o.distance_meters) : ""}</p>
 ${o.comment ? "<p>Izoh · " + esc(o.comment) + "</p>" : ""}
 ${o.items.map((i) => "<section><b>" + esc(i.product_name) + " " + esc(i.size_label) + "</b>" + line(i.qty + " × " + money(i.unit_price), money(i.line_total)) + "</section>").join("")}
 <section>${line("Taomlar", money(o.subtotal))}${line("Chegirma " + (o.promo_code || ""), money(o.discount))}${o.bonus_used ? line("Bonus", money(o.bonus_used)) : ""}${line("Yetkazish", money(o.delivery_fee))}<strong>${line("Jami", money(o.total))}</strong>${line("To‘lov", o.payment_method === "naqd" ? "Naqd pul" : o.payment_method)}</section>
 <footer><img src="/api/admin/menu-qr.svg" width="110" alt="Menyu QR-kodi"><br>Bizni tanlaganingiz uchun rahmat!<br>Yoqimli ishtaha!<br>Yana kutib qolamiz!</footer></article>`;
  sheet(
    '<div class="paper-options"><label>Qog‘oz o‘lchami<select id="paper"><option value="58">58 mm</option><option value="80">80 mm</option><option>A4</option></select></label>' +
      btn("print-now", "Chop etish yoki PDF saqlash", "primary full") +
      "</div>" +
      content,
    "print-preview",
  );
  const paper = $("#paper");
  paper.value = format;
  paper.onchange = () => {
    save("paper", paper.value);
    $(".receipt").dataset.paper = paper.value;
  };
}
// Move the already decoded images into the print layout. Cloning in
// beforeprint can leave a blank logo and QR while a fresh request starts.
let printSlot;
window.addEventListener("beforeprint", () => {
  const receipt = $(".print-preview .receipt");
  if (!receipt || printSlot) return;
  printSlot = document.createComment("receipt");
  receipt.replaceWith(printSlot);
  receipt.id = "print-copy";
  document.body.append(receipt);
});
window.addEventListener("afterprint", () => {
  const receipt = $("#print-copy");
  if (!receipt) return;
  receipt.removeAttribute("id");
  if (printSlot?.isConnected) printSlot.replaceWith(receipt);
  else receipt.remove();
  printSlot = null;
});
