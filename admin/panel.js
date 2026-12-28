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
  showArchive = false,
  customers = [];
const tabs = {
  home: ["Bosh sahifa", "layout-grid"],
  orders: ["Buyurtmalar", "clipboard-list"],
  menu: ["Menyu", "pizza"],
  promo: ["Aksiyalar", "tag"],
  settings: ["Sozlamalar", "settings"],
  customers: ["Mijozlar", "users"],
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
  $("#panel").hidden = true;
  $("#content").innerHTML = "";
  $("#pending").innerHTML = "";
  document.title = "Qaroqchi Pizza · Kirish";
  $("#login").innerHTML =
    `<form id="auth" class="box stack">${brand}<h2>Boshqaruv paneli</h2>${field("username", "Login", "", 'autocomplete="username" required')}${field("password", "Parol", "", 'type="password" autocomplete="current-password" required')}${submit("Kirish")}<a href="/">Menyuga qaytish</a></form>`;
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
  const { volume, mute, enabled } = audio.state();
  editor = "sound";
  sheet(
    `<div class="stack"><h2>Bildirishnomalar</h2><p>Yangi buyurtma qabul qilinguncha har 15 soniyada signal beriladi. Brauzer ochiq turishi kerak.</p><label>Ovoz balandligi<input type="range" name="volume" value="${volume}" min="0" max="100"></label>${btn(enabled ? "mute" : "enable", !enabled || mute ? "Ovozni yoqish" : "Ovozni o‘chirish", "light")}${btn("test", "Ovozni sinash", "primary")}</div>`,
  );
}
function badges() {
  const count = waiting().length;
  $("#badge").hidden = !count;
  $("#badge").textContent = count;
  $("#pending").innerHTML = count
    ? btn(
        "pending",
        icon("bell-ring") + count + " ta yangi buyurtma " + icon("arrow-right"),
        "gold full",
      )
    : "";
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
  $("h1").textContent = tabs[page][0];
  tools();
  badges();
}
const local = (t) => new Date(new Date(t).getTime() + 18000000).toISOString();
function dashboard() {
  const now = Date.now(),
    day = local(now).slice(0, 10);
  const today = all.filter((o) => local(o.created_at).startsWith(day));
  const done = all.filter((o) => o.status === "done");
  const paid = done.filter((o) => local(o.updated_at).startsWith(day));
  const sum = (list) => list.reduce((n, o) => n + o.total, 0);
  const counts = Object.create(null);
  paid
    .flatMap((o) => o.items)
    .forEach((x) => {
      const key = x.product_name;
      counts[key] = (counts[key] || 0) + x.qty;
    });
  const week = period === "week";
  const bars = Array.from({ length: week ? 7 : 8 }, (_, i) => {
    const dt = local(now - (6 - i) * 86400000).slice(0, 10);
    return [
      week
        ? dt.slice(8) + "." + dt.slice(5, 7)
        : String(i * 3).padStart(2, 0) + ":00",
      sum(
        week
          ? done.filter((o) => local(o.updated_at).startsWith(dt))
          : paid.filter(
              (o) => Math.floor(+local(o.updated_at).slice(11, 13) / 3) === i,
            ),
      ),
    ];
  });
  const max = Math.max(...bars.map((b) => b[1]), 1);
  const stats = [
    ["Bugungi tushum", money(sum(paid)), "banknote"],
    ["Bugungi buyurtmalar", today.length, "receipt-text"],
    ["Yangi", waiting().length, "bell"],
    ["Faol", all.filter(live).length, "timer"],
    [
      "Bugun bekor qilingan",
      today.filter((o) => o.status === "cancelled").length,
      "circle-x",
    ],
  ];
  const r = catalog.restaurant;
  return `<div class="between box availability"><div><span class="tag ${r.reason ? "cancelled" : "done"}">${esc(r.reason || "Restoran ochiq")}</span> <small>${r.start === r.end ? "Kun-u tun" : r.start + " – " + r.end}</small></div>${btn("tab:settings", "Boshqarish " + icon("chevron-right", 16), "plain red")}</div>
 <div class="metrics">${stats.map(([label, n, i]) => `<div class="box"><span>${icon(i, 18)} ${label}</span><strong>${n}</strong></div>`).join("")}</div>
 <div class="graphs"><div class="box"><div class="between"><h3>Savdo</h3><div>${btn("period:day", "Bugun", !week ? "light" : "plain")}${btn("period:week", "7 kun", week ? "light" : "plain")}</div></div><div class="bars">${bars.map(([label, n]) => `<div title="${money(n)}"><small>${n ? n.toLocaleString("ru-RU") : ""}</small><i style="height:${Math.max((n / max) * 120, 3)}px" class="${n ? "sold" : ""}"></i>${label}</div>`).join("")}</div></div>
 <div class="box stack"><h3>Bugungi ommabop taomlar</h3>${
   Object.entries(counts)
     .sort((a, b) => b[1] - a[1])
     .slice(0, 4)
     .map(
       ([name, n]) => `<div class="between">${esc(name)}<b>${n} dona</b></div>`,
     )
     .join("") || "<p>Hali yakunlangan buyurtma yo‘q.</p>"
 }</div></div>
 <div class="between recent"><h2>So‘nggi buyurtmalar</h2>${btn("tab:orders", "Barchasi " + icon("arrow-right", 18), "plain red")}</div>${cards(all.slice(0, 6))}`;
}
const elapsed = (t) =>
  Math.max(0, Math.floor((Date.now() - new Date(t)) / 60000)) + " daqiqa";
function cards(list) {
  return (
    '<div class="ordergrid">' +
    (list
      .map((o) => {
        const next = steps(o)[steps(o).indexOf(o.status) + 1];
        return `<article class="box stack"><div class="between"><h3>#${o.order_number}</h3>${statusTag(o)}</div><div class="between"><small>${dateTime(o.created_at)}</small>${live(o) ? `<small data-time="${o.created_at}">${elapsed(o.created_at)}</small>` : ""}</div><div class="between"><b>${esc(o.customer_name)}</b><a class="red" href="tel:${esc(o.phone)}">${esc(o.phone)}</a></div>
 <div>${icon(o.mode === "pickup" ? "store" : "bike", 18)} ${o.mode === "pickup" ? "Olib ketish" : esc([o.address, o.entrance, o.apartment, o.landmark].filter(Boolean).join(" · "))} ${o.lat != null ? `<div class="directions"><small>${o.lat}, ${o.lng}</small>${["yandex", "google"].map((provider) => `<a class="red" target="_blank" rel="noopener" href="${esc(QaroqchiMaps.navigation(o.lat, o.lng, provider))}">${provider === "google" ? "Google Maps" : "Yandex Maps"}</a>`).join("")}</div>` : ""}</div>${o.review ? `<p class="done rating">★ ${o.review.rating}/5 · ${esc(o.review.comment)}</p>` : ""}${o.comment ? "<p>" + esc(o.comment) + "</p>" : ""}${summary(o)}${o.cancel_reason ? '<p class="red">' + esc(o.cancel_reason) + "</p>" : ""}
 ${live(o) ? `<div class="row">${btn("reject:" + o.id, icon("x", 18), "light", "Bekor qilish")}${btn("advance:" + o.id + ":" + next, { accepted: "Qabul qilish", preparing: "Tayyorlashni boshlash", ready: "Tayyor", delivering: "Yetkazishga berish", done: "Yakunlash" }[next], "primary grow")}</div>` : ""}</article>`;
      })
      .join("") || '<p class="box">Buyurtma yo‘q</p>') +
    "</div>"
  );
}
function filtered() {
  return cards(
    all.filter(
      (o) =>
        (!filter || o.status === filter || (filter === "active" && live(o))) &&
        [
          o.order_number,
          o.customer_name,
          o.phone,
          o.address,
          ...o.items.map((x) => x.product_name),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    ),
  );
}
function ordersView() {
  return `<div class="row filters"><input id="query" aria-label="Qidirish" placeholder="Raqam, ism yoki telefon" value="${esc(query)}">${select("filter", "", [["", "Barchasi"], ["active", "Faol"], ...Object.entries({ ...labels, done: "Yakunlangan" })], filter)}</div><section id="list">${filtered()}</section>`;
}
function menuView() {
  const { categories, products } = catalog;
  const list = products.filter(
    (p) =>
      !!p.is_active !== showArchive &&
      (!productsFilter || p.category_id === productsFilter),
  );
  return `<div class="row filters">${btn("edit:0", icon("plus", 17) + "Taom", "primary")}${btn("categories", "Toifalar", "boxbtn")}${btn("archived", showArchive ? "Menyu" : "Arxiv", "boxbtn")}${select("catfilter", "", [[0, "Barcha toifalar"], ...categories.map((c) => [c.id, c.name])], productsFilter)}</div><div class="box menuitems">${list.map((p) => `<div class="entry">${photo(p)}<div class="grow"><b>${esc(p.name)}</b><p>${p.sizes.map((s) => esc(s.label) + " · " + money(s.price)).join(" / ") || "Narx so‘raladi"}</p>${!p.is_available ? '<small class="red">' + (p.stop_until ? dateTime(p.stop_until) + " gacha" : "To‘xtatilgan") + "</small>" : ""}</div><div class="row">${showArchive ? "" : btn("stop:" + p.id, p.is_available ? "To‘xtatish" : "Yoqish", p.is_available ? "light" : "done") + btn("edit:" + p.id, icon("pen-line", 18), "", "Tahrirlash")}${btn("archive:" + p.id, icon(showArchive ? "rotate-ccw" : "archive", 18), "", showArchive ? "Tiklash" : "Arxivlash")}</div></div>`).join("") || "Hozircha bo‘sh"}</div>`;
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
    )}${field("ingredients", "Tarkibi", p.ingredients, 'maxlength="500"')}${field("description", "Tavsif", p.description, 'maxlength="500"')}${fileField()}${toggle("featured", "Kapitan tanlovi", p.is_featured)}<div id="sizes" class="stack">${(p.sizes || [{}]).map(sizeLine).join("")}</div>${btn("addsize", "O‘lcham qo‘shish")}<small>O‘lcham bo‘lmasa, narx telefon orqali so‘raladi.</small>${submit()}</form>`,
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
        ["keep", r[k] > Date.now() ? dateTime(r[k]) + " gacha" : "O‘chiq"],
        [0, "Tugatish"],
        ...periods,
      ],
      "keep",
    );
  const num = (k, label, max = 10000000) =>
    field(k, label, r[k], `type="number" min="0" max="${max}" required`);
  return `<form id="settings" class="stack"><div class="box stack"><h3>Buyurtma qabul qilish</h3>${toggle("open", "Restoran ochiq", r.open)}<div class="row">${field("start", "Ochilish", r.start, 'type="time" required')}${field("end", "Yopilish", r.end, 'type="time" required')}</div><small>Toshkent vaqti. Ikkala vaqt teng bo‘lsa, kun-u tun ochiq.</small>${timer("pause", "Tanaffus")}${num("prep", "Tayyorlash vaqti (daqiqa)", 360)}${timer("busy", "Tig‘iz vaqt")}${num("extra", "Tig‘iz vaqtda qo‘shimcha daqiqa", 360)}</div>
 <div class="box stack"><h3>Yetkazish va aloqa</h3>${toggle("delivery", "Yetkazib berish", r.delivery)}${toggle("pickup", "Olib ketish", r.pickup)}${num("fee", "Yetkazish narxi")}${num("free", "Bepul yetkazish chegarasi (0 — o‘chiq)")}${field("phones", "Telefonlar (vergul bilan)", r.phones.join(", "))}${field("address", "Manzil", r.address)}${field("restaurantLat", "Restoran kengligi", r.restaurantLat, 'type="number" step="0.000000001" required')}${field("restaurantLng", "Restoran uzunligi", r.restaurantLng, 'type="number" step="0.000000001" required')}${field("telegram", "Telegram", r.telegram)}${field("instagram", "Instagram", r.instagram)}${btn("sound", "Bildirishnomalar", "light")}${btn("menu-qr", icon("qr-code") + "Menyu QR-kodi")}</div>${submit()}</form>`;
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
    .filter((x) => x.is_active)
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
    )}${field("value", "Chegirma miqdori", p.value ?? 0, 'type="number" min="0" max="10000000" required')}${field("max_discount", "Maksimal chegirma (0 — cheksiz)", p.max_discount || 0, 'type="number" min="0" max="10000000" required')}${field("minimum", "Minimal buyurtma summasi", p.min_subtotal || 0, 'type="number" min="0" required')}<div class="row">${field("starts_at", "Boshlanish · Toshkent", localDate(p.starts_at), 'type="datetime-local"')}${field("expires_at", "Tugash · Toshkent", localDate(p.expires_at), 'type="datetime-local"')}</div><div class="row">${field("max_uses", "Jami limit (0 — cheksiz)", p.max_uses || 0, 'type="number" min="0" required')}${field("per_customer_limit", "Mijoz limiti (0 — cheksiz)", p.per_customer_limit || 0, 'type="number" min="0" required')}</div><label>Mahsulotlar bo‘yicha cheklash<select name="scope_products" multiple size="4">${productOptions}</select></label><label>Toifalar bo‘yicha cheklash<select name="scope_categories" multiple size="3">${categoryOptions}</select></label>${toggle("public_announcement", "Mijozlarga bannerda ko‘rsatish", p.public_announcement)}${toggle("active", "Faol", p.is_active ?? true)}${toggle("paused", "Vaqtincha to‘xtatilgan", p.paused)}${submit()}</form>`,
  );
}
function promoCard(c, status) {
  const [label, cls] = status(c);
  const offer =
    c.type === "percent"
      ? c.value + "%"
      : c.type === "fixed"
        ? money(c.value)
        : "Bepul yetkazish";
  return `<article class="box promo-row"><div class="between"><div><b>${esc(c.code)}</b><small>${esc(c.title || "Kampaniya")}</small></div><span class="tag ${cls}">${label}</span></div><p>${offer} · ${c.used_count}${c.max_uses ? "/" + c.max_uses : ""} marta · minimum ${money(c.min_subtotal)}</p><div class="row">${btn("history:" + c.id, "Tarix", "light")}${c.archived ? "" : btn("code:" + c.id, icon("pen-line", 16) + "Tahrirlash", "light")}${btn("duplicate:" + c.id, "Nusxalash", "plain")}${c.archived ? "" : btn("pause:" + c.id, c.paused || !c.is_active ? "Yoqish" : "To‘xtatish", "plain")}${c.archived ? "" : btn("promo-archive:" + c.id, "Arxiv", "plain red")}</div></article>`;
}
function promos() {
  const status = (p) => {
    const now = Date.now();
    if (p.archived) return ["Arxiv", "cancelled"];
    if (p.paused || !p.is_active) return ["To‘xtatilgan", "cancelled"];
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
  return `<div class="between"><div><h2>Promokodlar</h2><p>Asia/Tashkent vaqti bilan kampaniyalarni boshqaring.</p></div>${btn("code:0", icon("plus", 17) + "Kampaniya qo‘shish", "primary")}</div><div class="metrics promo-metrics"><div class="box"><span>Jami kodlar</span><strong>${a.total || 0}</strong></div><div class="box"><span>Faol kampaniyalar</span><strong>${a.active || 0}</strong></div><div class="box"><span>Foydalanishlar</span><strong>${a.redemptions || 0}</strong></div><div class="box"><span>Berilgan chegirma</span><strong>${money(a.discounts || 0)}</strong></div><div class="box"><span>Aksiyali savdo</span><strong>${money(a.revenue || 0)}</strong></div></div><div class="stack">${cardsMarkup}</div><h2>Ommaviy bannerlar</h2><form id="promos" class="stack"><p>Rasm tanlanmasa, taom surati ishlatiladi.</p><div id="banners" class="stack">${catalog.restaurant.banners.map(bannerLine).join("")}</div>${btn("addbanner", "Banner qo‘shish", "boxbtn")}${submit()}</form>`;
}
let customerQuery = "";
function customersView() {
  return `<div class="row filters"><input id="customer-query" placeholder="Ism yoki telefon" value="${esc(customerQuery)}"></div><div class="ordergrid">${
    customers
      .filter((c) =>
        [c.name, c.phone]
          .join(" ")
          .toLowerCase()
          .includes(customerQuery.toLowerCase()),
      )
      .map(
        (c) =>
          `<article class="box stack"><div class="between"><h3>${esc(c.name || "Nomsiz mijoz")}</h3><span class="tag done">Tasdiqlangan</span></div><a class="red" href="tel:${esc(c.phone)}">${esc(c.phone)}</a><p>${c.completed_orders} ta yakunlangan buyurtma · ${money(c.total_spent)}</p><small>Ro‘yxatdan o‘tgan: ${dateTime(c.created_at)}${c.last_order_at ? " · Oxirgi buyurtma: " + dateTime(c.last_order_at) : ""}</small>${btn("customer-history:" + c.id, "Buyurtmalar tarixi", "light")}${btn("revoke:" + c.id, "Sessiyalarni tugatish", "plain red")}</article>`,
      )
      .join("") || '<p class="box">Mijoz topilmadi.</p>'
  }</div>`;
}
function draw() {
  nav();
  $("#content").innerHTML = {
    home: dashboard,
    orders: ordersView,
    settings: settingsView,
    menu: menuView,
    promo: promos,
    customers: customersView,
  }[page]();
}
function go(id) {
  page = id;
  draw();
  window.scrollTo(0, 0);
}
async function refresh(event = "sync") {
  const id = ++version;
  try {
    const [list, menu, customerList] = await Promise.all([
      api("admin/orders"),
      event !== "orders" || !catalog || page === "promo"
        ? api("admin/catalog")
        : catalog,
      api("admin/customers"),
    ]);
    if (id !== version) return;
    $("#network").hidden = true;
    const change = JSON.stringify(menu) !== JSON.stringify(catalog);
    const diff = JSON.stringify(list) !== JSON.stringify(all);
    all = list;
    catalog = menu;
    const customerDiff =
      JSON.stringify(customers) !== JSON.stringify(customerList);
    customers = customerList;
    if (!audio) {
      $("#login").innerHTML = "";
      $("#panel").hidden = false;
      audio = alerts(tools);
      draw();
      clockTimer = setInterval(updateTimers, 15000);
      stopStream = connect("admin/", refresh);
    }
    audio.set(waiting().map((o) => o.order_number + "-" + o.created_at));
    badges();
    if (page === "orders" && diff) $("#list").innerHTML = filtered();
    if (
      (page === "home" && (diff || change)) ||
      (["menu", "promo"].includes(page) && change) ||
      (page === "customers" &&
        customerDiff &&
        document.activeElement.id !== "customer-query")
    )
      draw();
  } catch (err) {
    if (err.status === 401) signOut(false);
    else {
      $("#network").hidden = false;
      if (!audio) {
        signOut(false);
        failure(err);
      }
    }
  }
}
async function change(body) {
  await api("admin/catalog", body);
  await refresh();
  if (page === "promo") draw();
}
actions(async (a, x, y, b) => {
  if (a === "tab") {
    if (x === "promo") await refresh();
    go(x);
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
        all
          .filter((o) => o.customer_id === +x)
          .map(
            (o) =>
              `<article class="box stack"><div class="between"><b>#${esc(o.order_number)}</b>${statusTag(o)}</div><small>${dateTime(o.created_at)}</small>${summary(o)}</article>`,
          )
          .join("") || "<p>Buyurtma yo‘q</p>"
      }</div>`,
    );
  if (a === "revoke" && confirm("Mijozning barcha sessiyalari tugatilsinmi?")) {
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
  }
  if (a === "mute") {
    const { volume, mute } = audio.state();
    audio.prefs(volume, !mute);
    sound();
  }
  if (a === "sound") sound();
  if (a === "period") {
    period = x;
    draw();
  }
  if (a === "pending") {
    filter = "new";
    query = "";
    go("orders");
  }
  if (a === "advance") {
    await api("admin/orders/" + x, { status: y });
    await refresh();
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
    confirm(showArchive ? "Taom tiklansinmi?" : "Arxivga olinsinmi?")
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
        "PIZZA" + Math.random().toString(36).slice(2, 7).toUpperCase();
  }
  if (a === "duplicate") {
    const code = prompt(
      "Yangi kod",
      "PIZZA" + Math.random().toString(36).slice(2, 7).toUpperCase(),
    );
    if (code) await change({ action: "promo-duplicate", id: +x, code });
  }
  if (
    a === "pause" ||
    (a === "promo-archive" && confirm("Promokod arxivlansinmi?"))
  ) {
    await change({
      action: a === "pause" ? "promo-pause" : "promo-archive",
      id: +x,
    });
  }
  if (a === "edit") productForm(x);
  if (a === "categories") categories();
  if (a === "deletecat" && confirm("Bo‘sh toifa o‘chirilsinmi?")) {
    await change({ action: "category", id: +x, remove: true });
    categories();
  }
  if (a === "drop") b.parentElement.remove();
  if (a === "addsize") $("#sizes").insertAdjacentHTML("beforeend", sizeLine());
  if (a === "addbanner")
    $("#banners").insertAdjacentHTML("beforeend", bannerLine());
});
document.addEventListener("input", (e) => {
  if (e.target.id === "query") {
    query = e.target.value;
    $("#list").innerHTML = filtered();
  }
  if (e.target.id === "customer-query") {
    customerQuery = e.target.value;
    const temp = document.createElement("div");
    temp.innerHTML = customersView();
    $("#content .ordergrid").replaceWith($(".ordergrid", temp));
  }
  if (e.target.name === "volume")
    audio.prefs(+e.target.value, audio.state().mute);
});
document.addEventListener("change", (e) => {
  if (e.target.name === "filter") {
    filter = e.target.value;
    $("#list").innerHTML = filtered();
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
    if (f.id === "auth") {
      await api("admin/login", v);
      return await refresh();
    }
    if (f.id === "product") {
      const sizes = $$(".variant", f).map((el) => ({
        id: +el.dataset.id,
        label: $("[name=label]", el).value,
        price: +$("[name=price]", el).value,
      }));
      await change({
        action: "product",
        id,
        name: v.name,
        category_id: +v.category_id,
        description: v.description,
        ingredients: v.ingredients,
        is_featured: !!v.featured,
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
      await refresh();
    }
    if (f.id === "settings") {
      for (const k of ["open", "delivery", "pickup"]) v[k] = !!v[k];
      for (const k of ["fee", "free", "prep", "extra"]) v[k] = Number(v[k]);
      v.restaurantLat = Number(v.restaurantLat);
      v.restaurantLng = Number(v.restaurantLng);
      v.phones = v.phones
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      await api("admin/settings", {
        ...v,
        pause: duration(v.pause),
        busy: duration(v.busy),
      });
      await refresh();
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
        per_customer_limit: +v.per_customer_limit,
        scope_product_ids: selectedProducts,
        scope_category_ids: selectedCategories,
        title: v.title,
        description: v.description,
        public_announcement: !!v.public_announcement,
        paused: !!v.paused,
        active: !!v.active,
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
