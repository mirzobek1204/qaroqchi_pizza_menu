let menu,
  r,
  products = [],
  selected = read("sizes", {}),
  favorites = new Set(read("fav", [])),
  recentlyViewed = read("recent", []),
  cart = read("cart", []),
  cat = 0,
  query = "",
  onlyFav = false,
  detail,
  orders = [],
  view = "",
  busy = false,
  promo = null;
let promoCampaignTimer;
let customerSession = null;
const draft = {
  mode: "delivery",
  name: "",
  phone: "+998 ",
  address: "",
  entrance: "",
  apartment: "",
  landmark: "",
  comment: "",
  payment: "naqd",
};
const emptyAddress = {
  address: "",
  apartment: "",
  landmark: "",
  entrance: "",
  lat: null,
  lng: null,
};
const addressKeys = Object.keys(emptyAddress);
function useAddress(data) {
  for (const key of addressKeys) draft[key] = data?.[key] ?? emptyAddress[key];
  draft.mode = "delivery";
}
function addressData() {
  return Object.fromEntries(addressKeys.map((k) => [k, draft[k]]));
}
// Drafts stay in memory until the customer explicitly saves an address.
useAddress(read("saved-address", null));
const savedContact = read("guest-contact", null);
if (savedContact) {
  draft.name = savedContact.name;
  draft.phone = savedContact.phone;
}
let stopEvents,
  loginPhone = "",
  loginName = "",
  resendTimer,
  otpDeadline = 0,
  otpPending = false;
let lastOtp, manualSms;
try {
  lastOtp = JSON.parse(sessionStorage.getItem("qp-pending"));
} catch {}
function rememberOtp(value) {
  lastOtp = value;
  try {
    if (value) sessionStorage.setItem("qp-pending", JSON.stringify(value));
    else sessionStorage.removeItem("qp-pending");
  } catch {}
}
const by = (id) => products.find((p) => p.id === Number(id));
const size = (p) => p.sizes.find((s) => s.id === selected[p.id]) || p.sizes[0];
const price = (p, s = size(p)) =>
  Math.round((s.price * (100 - p.discount_percent)) / 100);
const text = (p) =>
  p.description || p.ingredients?.split(" · ").join(", ") || p.category;
const fav = (p) =>
  btn(
    "fav:" + p.id,
    icon("heart", 20),
    "round fav " + (favorites.has(p.id) ? "liked" : ""),
    "Sevimlilar",
    'aria-pressed="' + favorites.has(p.id) + '"',
  );
const nav = (a, i, l) =>
  btn(
    a,
    icon(i) +
      "<span>" +
      l +
      "</span>" +
      (a === "cart" ? '<b class="badge"></b>' : ""),
    "plain " + a,
    l,
  );
const wordmark =
  '<a class="brand" href="/" aria-label="Qaroqchi Pizza"><img src="/assets/logo.webp" width="54" height="54" alt=""><span>Qaroqchi <em>Pizza</em></span></a>';
function topbar() {
  const phone = r.phones[0];
  $("#top").innerHTML =
    wordmark +
    `<nav class="links">${btn("home", "Bosh sahifa", "plain")}${btn("cat:0", "Menyu", "plain")}<a href="#about">Biz haqimizda</a><a href="#aloqa">Aloqa</a></nav>` +
    (phone
      ? `<a href="tel:${esc(phone.replace(/\s/g, ""))}" class="btn primary phone">${icon("phone", 16)}${esc(phone)}</a>`
      : "") +
    btn("favorites", icon("heart"), "round hearts", "Sevimlilar") +
    nav("orders", "clipboard-list", "Buyurtmalar") +
    nav("profile", "user-round", customerSession ? "Profilim" : "Kirish") +
    nav("cart", "shopping-bag", "Savat");
  $("#mobile").innerHTML =
    nav("home", "layout-grid", "Menyu") +
    nav("cart", "shopping-bag", "Savat") +
    nav("orders", "clipboard-list", "Buyurtmalar") +
    nav("profile", "user-round", "Profil");
  $("#search").oninput = (e) => {
    query = e.target.value;
    cat = 0;
    onlyFav = false;
    render();
    if (query) showCategories();
  };
}
let otpRules = { resend: 60, lifetime: 180 };
const guestAction = () =>
  btn("close", "Mehmon sifatida davom etish", "plain red guest");
function openCustomerAuth(change = false) {
  view = "auth";
  if (!change && lastOtp?.expires > Date.now()) {
    loginPhone = lastOtp.phone;
    otpDeadline =
      lastOtp.retry ??
      lastOtp.expires - (otpRules.lifetime - otpRules.resend) * 1000;
    return showOtp();
  }
  sheet(
    `<form id="customer-phone" class="stack"><span class="auth-icon">${icon("phone")}</span><h2>Telefon orqali kirish</h2><p>Raqamingizni tasdiqlash uchun SMS kod yuboramiz.</p>
    <label>Telefon raqami<input name="customer_phone" type="tel" inputmode="tel" aria-describedby="phone-error" autocomplete="tel" placeholder="+998 XX XXX XX XX" value="${esc(formatPhone(loginPhone || draft.phone))}" required><small id="phone-error" class="red" role="alert"></small></label>
    <label>Ismingiz (yangi mijozlar uchun)<input name="customer_name" maxlength="70" minlength="2" autocomplete="name" value="${esc(loginName)}"></label>
    ${manualSms ? `<small class="warn">${manualSms.available ? "Haqiqiy pullik SMS faqat bir marta yuboriladi. Raqamni tekshiring." : "SMS sinov limiti tugadi. Qayta yuborish o‘chirilgan."}</small>` : ""}
    <button class="primary full" ${manualSms?.available === false ? "disabled" : ""}>SMS kod yuborish</button>${guestAction()}</form>`,
    "auth-dialog",
  );
}
async function requestOtp(button) {
  if (button.disabled || otpPending) return;
  if (lastOtp?.phone === loginPhone && (lastOtp.retry ?? 0) > Date.now())
    return openCustomerAuth();
  otpPending = true;
  button.disabled = true;
  const phone = loginPhone;
  const label = button.textContent;
  button.textContent = "Yuborilmoqda…";
  button.setAttribute("aria-busy", "true");
  try {
    const data = await api("customer/request-code", {
      phone,
      confirmSend: true,
    });
    if (manualSms) manualSms.available = false;
    otpDeadline = Date.now() + otpRules.resend * 1000;
    rememberOtp({
      phone,
      retry: otpDeadline,
      expires: Date.now() + otpRules.lifetime * 1000,
    });
    if (!dialog.open || !button.isConnected) return;

    showOtp(data.devCode);
  } finally {
    otpPending = false;
    if (button.isConnected) {
      button.disabled = false;
      button.textContent = label;
      button.removeAttribute("aria-busy");
    }
  }
}
function showOtp(devCode) {
  sheet(
    `<form id="customer-otp" class="stack"><h2>SMS kodni kiriting</h2><p>${esc(loginPhone)} · Kod ${otpRules.lifetime / 60} daqiqa amal qiladi.</p>
    <input name="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required aria-label="SMS kodi">
    ${devCode ? `<small class="warn">Mahalliy sinov kodi: ${esc(devCode)}</small>` : ""}
    <label>Ismingiz (yangi mijozlar uchun)<input name="customer_name" maxlength="70" minlength="2" value="${esc(loginName)}"></label>
    <button class="primary full">Tasdiqlash</button>
    ${manualSms ? "<small>Sinov limiti bir dona SMS. Qayta yuborish o‘chirilgan.</small>" : btn("customer-resend", "Qayta yuborish", "light") + btn("change-phone", "Raqamni o‘zgartirish", "plain")}${guestAction()}</form>`,
    "auth-dialog",
  );
  $("[name=otp]", dialog).focus();
  clearInterval(resendTimer);
  if (manualSms) return;
  const resend = $("[data-act=customer-resend]", dialog);
  function tick() {
    const left = Math.ceil((otpDeadline - Date.now()) / 1000);
    resend.disabled = left > 0;
    resend.textContent = "Qayta yuborish" + (left > 0 ? ` (${left} s)` : "");
    if (left <= 0 || !resend.isConnected) clearInterval(resendTimer);
  }
  tick();
  resendTimer = setInterval(tick, 500);
}
let identityRequest = 0;
async function refreshCustomer() {
  const request = ++identityRequest;
  const previous = customerSession;
  const state = await api("customer/me");
  if (request !== identityRequest) return;
  customerSession = state.customer;
  otpRules = state.otpRules || otpRules;
  manualSms = state.manualSms;
  if (customerSession && view === "welcome") closeSheet();
  if (previous?.id !== customerSession?.id) {
    orders = [];
    promo = null;
    editingRecipient = false;
    draft.remember = false;
    draft.phone = customerSession?.phone || "+998 ";
    draft.name = customerSession?.name || "";
    if (previous) {
      useAddress(null);
      draft.comment = "";
      loginPhone = loginName = "";
    }
    if (customerSession) useAddress(customerSession.addresses?.[0]);
    if (menu) {
      topbar();
      render();
    }
  }
  favorites = new Set(customerSession?.favorites || read("fav", []));
}
async function accountChange(body) {
  customerSession = (await api("customer/profile", body)).customer;
  identityRequest++;
}
function savedAddresses() {
  const list = customerSession?.addresses || [];
  return list.length
    ? `<div class="stack saved-list"><h3>Saqlangan manzillar</h3>${list.map((a) => `<div class="row">${btn("address:" + a.id, icon("map-pin", 17) + esc([a.address, a.apartment, a.landmark].filter(Boolean).join(" · ")), "grow light")}${btn("forget:" + a.id, icon("trash-2", 17), "round", "O‘chirish")}</div>`).join("")}</div>`
    : "";
}
function profile() {
  view = "profile";
  sheet(
    `<div class="stack account"><h2>Profilim</h2><form id="customer-profile" class="stack"><b>${esc(customerSession.phone)}</b><label>Ismingiz<input name="profile_name" maxlength="70" required minlength="2" value="${esc(customerSession.name)}"></label><button class="primary">Saqlash</button></form>
  ${savedAddresses()}${btn("location", icon("map-pin") + "Manzil qo‘shish")}
  ${btn("orders", icon("clipboard-list") + "Buyurtmalarim")}
  ${btn("favorites", icon("heart") + "Sevimlilar")}
  ${btn("customer-logout", icon("log-out") + "Chiqish", "light")}${contacts()}</div>`,
    "drawer",
  );
}
async function reloadIdentity() {
  stopEvents?.();
  generation++;
  orderGeneration++;
  await refreshCustomer();
  closeSheet();
  topbar();
  render();
  await refresh();
  stopEvents = connect("", refresh);
}
const contacts = () =>
  `<div class="stack"><h3>${esc(r.name)}</h3><p>${esc(r.address)}</p><span>${icon("clock-3", 17)} ${esc(hoursText(r))}${r.minutes ? " · Tayyorlash " + r.minutes + " daqiqa" : ""}</span>${r.phones.map((n) => `<a href="tel:${esc(n.replace(/\s/g, ""))}">${icon("phone", 16)} ${esc(n)}</a>`).join("")}<div class="row">${["instagram", "telegram"].map((k) => (r[k] ? `<a href="${esc(r[k])}" rel="noopener" target="_blank">${k === "instagram" ? "Instagram" : "Telegram"}</a>` : "")).join("")}</div></div>`;
function updateBadge() {
  for (const b of $$(".badge")) {
    b.textContent = cart.reduce((n, x) => n + x.qty, 0);
    b.hidden = !cart.length;
  }
}
function featured(p) {
  return btn(
    "product:" + p.id,
    photo(p) +
      `<span class="grow">${esc(p.name)}<strong>${p.is_available ? (size(p) ? money(price(p)) : "Narxni so‘rang") : "Tugagan"}</strong></span>` +
      icon("shopping-bag", 18),
    "mini",
  );
}
const motion = matchMedia("(prefers-reduced-motion: reduce)");
function recommendationsBanner() {
  const burger = products.find(
    (p) => /burger/i.test(p.category) && p.is_available,
  );
  const banners = (r.banners || [])
    .map((b) => ({ ...b, image: b.image || by(b.product)?.image }))
    .filter((b) => b.image);
  if (burger)
    banners.push({
      title: "Yana nimadir mazali?",
      subtitle:
        "Burger, doner va boshqa sevimli taomlaringizni ham ko‘rib chiqing.",
      image: burger.image,
      category: burger.category_id,
    });
  if (!banners.length) return "";
  return `<section class="offers rail" aria-label="Tavsiyalar">${banners.map((b) => `<article class="offer"><img loading="lazy" decoding="async" src="${esc(b.image)}" alt=""><div><h2>${esc(b.title)}</h2><p>${esc(b.subtitle)}</p>${btn(by(b.product) ? "product:" + Number(b.product) : "cat:" + (b.category || 0), "Ko‘rish " + icon("arrow-right", 16), "gold")}</div></article>`).join("")}</section>`;
}
function campaignMarkup() {
  const campaigns = (menu?.campaigns || []).filter(
    (x) => x.public_announcement,
  );
  if (!campaigns.length) return "";
  const food = products.find((p) => p.is_available && p.image);
  return `<section class="campaigns" aria-label="Aksiyalar">${campaigns.map((c) => `<article class="campaign-card" data-expires="${esc(c.expires_at || "")}">${food ? photo(food, "campaign-photo") : ""}<div><span class="eyebrow">MAXSUS TAKLIF</span><h2>${esc(c.title || "Qaroqchi Pizza aksiyasi")}</h2><p>${esc(c.description || c.label || "")}</p><small>${c.type === "percent" ? c.value + "% chegirma" : c.type === "fixed" ? money(c.value) + " chegirma" : "Yetkazish bepul"}${c.min_subtotal ? " · Min. " + money(c.min_subtotal) : ""}</small></div><div class="campaign-code"><b>${esc(c.code)}</b><button type="button" data-act="copy-promo:${esc(c.code)}">${icon("copy", 16)} Nusxalash</button><span class="campaign-countdown">Vaqt cheksiz</span></div><button type="button" class="gold campaign-use" data-act="use-promo:${esc(c.code)}">Hozir foydalanish</button></article>`).join("")}</section>`;
}
function startCampaignTimers() {
  clearInterval(promoCampaignTimer);
  const tick = () =>
    $$(".campaign-card").forEach((card) => {
      const end = Date.parse(card.dataset.expires);
      const out = $(".campaign-countdown", card);
      if (!out || !end) return;
      const left = Math.max(0, end - serverNow());
      if (!left) {
        const rail = card.parentElement;
        card.remove();
        if (!rail.childElementCount) {
          rail.remove();
          clearInterval(promoCampaignTimer);
        }
        return;
      }
      const h = Math.floor(left / 3600000),
        m = Math.floor(left / 60000) % 60,
        s = Math.floor(left / 1000) % 60;
      out.textContent = left
        ? `Tugashiga ${h} soat ${m} daqiqa ${s} soniya`
        : "Muddati tugagan";
    });
  tick();
  if ($(".campaign-card[data-expires]:not([data-expires=''])"))
    promoCampaignTimer = setInterval(tick, 1000);
}
function sizes(p) {
  if (!p.sizes.length) return "";
  if (p.sizes.length === 1)
    return `<strong class="single-price">${money(price(p))}</strong>`;
  return `<div class="variants" role="group" aria-label="O‘lcham va narx">${p.sizes.map((s) => btn("size:" + p.id + ":" + s.id, `<i></i><span>${esc(s.label)}</span><b>${money(price(p, s)).replace(/\s/g, "\u202f")}</b>`, size(p) === s ? "active" : "", "", 'aria-pressed="' + (size(p) === s) + '"')).join("")}</div>`;
}
function selectedQty(p) {
  return cart.find((x) => x.id === p.id && x.sizeId === size(p)?.id)?.qty || 0;
}
function buyAction(p) {
  if (!p.is_available || !size(p))
    return btn(
      "product:" + p.id,
      p.is_available ? "Narxni so‘rang" : "Tugagan",
      "full light",
    );
  const qty = selectedQty(p);
  return qty
    ? counter(qty, "p" + p.id)
    : btn(
        "add:" + p.id,
        icon("shopping-bag", 16) + "Savatga",
        "primary full add-cta",
        "Savatga qo‘shish",
      );
}
function segments(p) {
  if (p.sizes.length < 2) return "";
  const cm = p.sizes.every((s) => /^\d+\s*cm$/i.test(s.label));
  return `<div class="segments ${cm ? "cm" : ""}" role="group" aria-label="O‘lcham">${p.sizes.map((s) => btn("size:" + p.id + ":" + s.id, esc(cm ? parseInt(s.label, 10) : s.label), size(p) === s ? "active" : "", s.label, `aria-pressed="${size(p) === s}"`)).join("")}</div>`;
}
function card(p) {
  return `<article class="card" data-product="${p.id}">${fav(p)}${p.discount_percent ? `<span class="sale">−${p.discount_percent}%</span>` : ""}${btn("product:" + p.id, photo(p) + `<h3>${esc(p.name)}</h3>`, "cover")}<p>${esc(text(p))}</p>${segments(p)}<div class="buy-row"><strong class="selected-price" aria-live="polite">${size(p) ? money(price(p)) : ""}</strong><div class="buy">${buyAction(p)}</div></div></article>`;
}
function syncProduct(p) {
  const root = $('[data-product="' + p.id + '"]');
  if (root) {
    for (const row of $$(".segments button", root)) {
      const on = row.dataset.act === "size:" + p.id + ":" + size(p).id;
      row.classList.toggle("active", on);
      row.setAttribute("aria-pressed", on);
    }
    const buy = $(".buy", root);
    const focused = buy.contains(document.activeElement),
      action = document.activeElement?.dataset?.act;
    if (Number($(".counter b", buy)?.textContent || 0) !== selectedQty(p))
      buy.innerHTML = buyAction(p);
    const label = $(".selected-price", root);
    if (size(p) && label.textContent !== money(price(p)))
      label.textContent = money(price(p));
    if (focused)
      ($('[data-act="' + action + '"]', buy) || $("button", buy)).focus({
        preventScroll: true,
      });
  }
  for (const label of $$('[data-act="product:' + p.id + '"] strong'))
    if (p.is_available && size(p)) label.textContent = money(price(p));
}
function captainSection() {
  const picks = products.filter((p) => p.is_featured && p.is_available);
  return picks.length
    ? `<h2 class="heading">${icon("crown", 28)} Kapitan tanlovi</h2><div class="rail picks">${picks.map(featured).join("")}</div>`
    : "";
}
function footerMarkup() {
  const cats = menu?.categories || [];
  const { restaurantLat: lat, restaurantLng: lng } = r;
  const pinned = lat != null && lng != null;
  const target = encodeURIComponent(pinned ? lat + "," + lng : r.address);
  const google =
    r.mapUrl ||
    (target ? "https://www.google.com/maps/search/?api=1&query=" + target : "");
  const directions = target
    ? "https://www.google.com/maps/dir/?api=1&destination=" + target
    : "";
  return `<div class="wrap footer-grid"><div class="footer-brand" id="about">${wordmark}<p>Sevimli taomlaringiz — har doim issiq va mazali!</p><div class="socials"><a href="${esc(r.instagram || "https://www.instagram.com/qaroqchi_pizza/")}" target="_blank" rel="noopener" aria-label="Instagram">${icon("camera", 19)}</a><a href="${esc(r.telegram || "https://t.me/qaroqchi_pizza")}" target="_blank" rel="noopener" aria-label="Telegram">${icon("send", 19)}</a></div></div><div><h3>Menyu</h3><div class="footer-links">${cats.map((c) => btn("cat:" + c.id, esc(c.name), "plain")).join("")}</div></div><div><h3>Aloqa</h3><div class="footer-links">${(r.phones || ["+998 91 261 30 00", "+998 91 260 30 00"]).map((n) => `<a href="tel:${esc(n.replace(/\s/g, ""))}">${icon("phone", 16)} ${esc(n)}</a>`).join("")}<span>${icon("clock-3", 16)} ${esc(hoursText(r))}</span><span class="availability-dot ${r.reason ? "closed" : ""}"><i></i>${r.reason ? "Hozir yopiq" : "Hozir ochiq"}</span>${r.nextOpening ? `<small>Ochilish · ${dateTime(r.nextOpening)}</small>` : ""}</div></div><div class="location-card">${icon("map-pin", 26)}<h3>Manzilimiz</h3><p>${esc(r.address || "Manzilni telefon orqali aniqlang")}</p><div class="map-actions">${google ? `<a href="${esc(google)}" target="_blank" rel="noopener" title="Google Maps">Xaritada ko‘rish</a>` : ""}${directions ? `<a href="${esc(directions)}" target="_blank" rel="noopener">${icon("navigation", 16)} Yo‘nalish olish</a>` : ""}</div>${r.phones[0] ? `<a href="tel:${esc(r.phones[0].replace(/\s/g, ""))}">${icon("phone", 15)} Qo‘ng‘iroq qilish</a>` : ""}${pinned ? `<div class="footer-map" data-footer-map data-lat="${lat}" data-lng="${lng}"></div>` : ""}</div></div><div class="footer-bottom"><div class="wrap"><span>© ${localStamp(serverNow()).slice(0, 4)} ${esc(r.name)}</span><span class="clock">${icon("clock-3", 14)} Beruniy <time id="beruniy"></time></span><span>Sayt qulay buyurtma uchun yaratildi</span>${btn("top", icon("arrow-up", 16), "plain", "Yuqoriga qaytish")}</div></div>`;
}
function setNavigation() {
  for (const b of $$("#mobile button")) {
    const active = dialog.open
      ? view === "auth"
        ? "profile"
        : view === "location" && locationReturnToCart
          ? "cart"
          : ["ticket", "review"].includes(view)
            ? "orders"
            : view
      : "home";
    if (b.dataset.act === active) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
}
function showCategories() {
  const top = $("#showcase").getBoundingClientRect().bottom + scrollY;
  const header = $("header");
  window.scrollTo(
    0,
    Math.max(
      0,
      top -
        (getComputedStyle(header).position === "sticky"
          ? header.offsetHeight
          : 0),
    ),
  );
}
function render() {
  updateBadge();
  setNavigation();
  $(".hearts").classList.toggle("liked", onlyFav);
  $("#message").innerHTML = r.reason
    ? `<div class="warn">${esc(reasonText(r))}</div>`
    : "";
  $("#showcase").hidden = !!(query || onlyFav);
  $(".hero-cta").disabled = false;
  $("#cats").innerHTML = menu.categories
    .map((c) =>
      btn(
        "cat:" + c.id,
        photo(products.find((p) => p.category_id === c.id)) + esc(c.name),
        "category-card " + (cat === c.id ? "primary" : ""),
      ),
    )
    .join("");
  const norm = (s) => s.toLowerCase().replace(/[‘’'`]/g, "");
  const list = products.filter(
    (p) =>
      (!cat || p.category_id === cat) &&
      (!onlyFav || favorites.has(p.id)) &&
      norm(
        [p.name, p.category, p.ingredients, p.description].join(" "),
      ).includes(norm(query.trim())),
  );
  const popular = menu.popular.map(by).filter(Boolean);
  const title = onlyFav
    ? "Sevimlilar"
    : query
      ? "Qidiruv natijalari"
      : menu.categories.find((c) => c.id === cat)?.name || "Barcha taomlar";
  $("#results").innerHTML =
    `<h2 class="heading">${esc(title)} <small>${list.length} ta</small>${query || onlyFav ? btn("home", "Tozalash", "plain red") : ""}</h2><div class="grid">${list.map(card).join("")}${!query && !onlyFav ? campaignMarkup() : ""}</div>${!list.length ? empty("Taom topilmadi") : ""}${!cat && !query && !onlyFav ? recommendationsBanner() + captainSection() + (popular.length ? `<h2 class="heading">${icon("flame")} Ko‘p buyurtma qilingan</h2><div class="rail picks">${popular.map(featured).join("")}</div>` : "") : ""}`;
  startCampaignTimers();
  const nextFooter = footerMarkup();
  if (nextFooter !== footerContent) {
    footerObserver?.disconnect();
    footerMap?.destroy();
    footerContent = nextFooter;
    $("footer").innerHTML = nextFooter;
    tickClock();
    observeFooterMap();
  }
}
let footerObserver, footerMap, footerContent;
function observeFooterMap() {
  const target = $("[data-footer-map]");
  if (!target || !window.QaroqchiMaps) return;
  footerObserver?.disconnect();
  footerObserver = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      footerObserver.disconnect();
      footerMap = window.QaroqchiMaps.mount(target, {
        coords: [Number(target.dataset.lng), Number(target.dataset.lat)],
        restaurant: true,
        editable: false,
      });
    },
    { rootMargin: "240px" },
  );
  footerObserver.observe(target);
}
const empty = (t) =>
  `<div class="empty stack"><img src="/assets/logo.webp" alt=""><h3>${t}</h3>${view === "orders" ? "<p>Sevimli taomingizni tanlang va birinchi buyurtmangizni bering.</p>" : ""}${btn("home", "Menyuga qaytish", "primary")}</div>`;
const counter = (n, id) =>
  `<div class="row counter">${btn("qty:" + id + ":-1", icon(n === 1 && typeof id === "number" ? "trash-2" : "minus", 17), "plain", "Kamaytirish")}<b>${n}</b>${btn("qty:" + id + ":1", icon("plus", 17), "plain", "Ko‘paytirish")}</div>`;
function openProduct(id) {
  const p = by(id);
  if (!p) return;
  recentlyViewed = [p.id, ...recentlyViewed.filter((x) => x !== p.id)].slice(
    0,
    8,
  );
  save("recent", recentlyViewed);
  view = "product";
  detail = { id: p.id, qty: 1, extra: new Set() };
  drawProduct();
  dialog.scrollTop = 0;
}
const suggestions = (p) =>
  products.filter(
    (x) =>
      x.id !== p.id &&
      x.is_available &&
      size(x) &&
      ["Qo‘shimchalar", "Ichimliklar"].includes(x.category),
  );
const recommendations = (p) => {
  const cartIds = new Set(cart.map((x) => x.id));
  const related = products.filter(
    (x) =>
      x.id !== p.id &&
      x.is_available &&
      size(x) &&
      !cartIds.has(x.id) &&
      (x.category_id === p.category_id ||
        ["Qo‘shimchalar", "Ichimliklar"].includes(x.category)),
  );
  const popular = (menu?.popular || [])
    .map(by)
    .filter((x) => x && x.is_available);
  return [...recentlyViewed.map(by), ...related, ...popular].filter(
    (x, i, list) =>
      x && x.id !== p.id && list.findIndex((y) => y?.id === x.id) === i,
  );
};
function drawProduct() {
  const p = by(detail.id);
  if (!p) return closeSheet();
  const extras = suggestions(p).slice(0, 4);
  const related = recommendations(p).slice(0, 4);
  detail.extra = new Set(
    extras.filter((x) => detail.extra.has(x.id)).map((x) => x.id),
  );
  const amount =
    (size(p) ? price(p) * detail.qty : 0) +
    extras.reduce((n, x) => n + (detail.extra.has(x.id) ? price(x) : 0), 0);
  sheet(
    `<div class="detail"><div class="visual">${photo(p, "", true)}${fav(p)}</div><div class="stack"><h2>${esc(p.name)}</h2>${p.ingredients ? "<p>" + esc(p.ingredients) + "</p>" : ""}${p.description && p.description !== p.ingredients ? "<p>" + esc(p.description) + "</p>" : ""}${sizes(p)}${size(p) && p.is_available ? `<div class="between">${counter(detail.qty, "d")}<small>Miqdor</small></div><b>Qo‘shimcha tanlang</b><div class="rail extras">${extras.map((x) => btn("extra:" + x.id, photo(x) + esc(x.name) + "<small>+" + money(price(x)) + "</small>", detail.extra.has(x.id) ? "picked" : "")).join("")}</div><b>Sizga ham yoqishi mumkin</b><div class="rail extras related">${related.map((x) => btn("product:" + x.id, photo(x) + esc(x.name) + "<small>" + money(price(x)) + "</small>")).join("")}</div>${btn("confirm", "Savatga qo‘shish · " + money(amount), "primary full confirm")}` : p.is_available && r.phones.length ? `<a class="btn primary" href="tel:${esc(r.phones[0])}">Narxni so‘rang</a>` : "Tugagan"}</div></div>`,
    "product",
  );
}
function add(p, qty = 1) {
  if (!p?.is_available || !size(p)) return;
  const x = cart.find((x) => x.id === p.id && x.sizeId === size(p).id);
  if (x) x.qty = Math.min(50, x.qty + qty);
  else cart.push({ id: p.id, sizeId: size(p).id, qty });
}
function syncCart(touched) {
  for (const p of touched || products) if (p) syncProduct(p);
  save("cart", cart);
  updateBadge();
  if (dialog.open && view === "cart") drawCart();
}
function lines() {
  return cart.map((x) => {
    const p = by(x.id),
      s = p?.sizes.find((s) => s.id === x.sizeId);
    return {
      ...x,
      p,
      s,
      price: s ? price(p, s) : 0,
      invalid: !s || !p.is_available,
    };
  });
}
function totals() {
  const items = lines(),
    sub = items.reduce((n, x) => n + x.qty * x.price, 0);
  const eligible = items.reduce(
    (sum, x) =>
      !promo ||
      ((!promo.productIds.length || promo.productIds.includes(x.id)) &&
        (!promo.categoryIds.length ||
          promo.categoryIds.includes(x.p?.category_id)))
        ? sum + x.qty * x.price
        : sum,
    0,
  );
  const active =
    promo &&
    sub >= promo.min_subtotal &&
    eligible &&
    !(Date.parse(promo.expires_at) <= serverNow())
      ? promo
      : null;
  const discount = Math.min(
    active?.max_discount || Infinity,
    active?.type === "percent"
      ? Math.round((eligible * active.value) / 100)
      : active?.type === "fixed"
        ? Math.min(eligible, active.value)
        : 0,
  );
  const fee =
    draft.mode === "pickup" ||
    active?.type === "free_delivery" ||
    (r.free && sub - discount >= r.free)
      ? 0
      : r.fee;
  return { sub, discount, fee, total: sub + fee - discount, active, items };
}
function field(key, label, max, attrs = "") {
  return `<label>${label}<input name="${key}" value="${esc(draft[key])}" maxlength="${max}" ${attrs}></label>`;
}
let preferredContact = savedContact,
  editingRecipient = false;
function rememberWelcome() {
  try {
    sessionStorage.setItem("qp-welcome", "1");
  } catch {}
}
function showWelcome() {
  if (
    customerSession ||
    preferredContact?.name ||
    lastOtp?.expires > Date.now() ||
    dialog.open
  )
    return;
  try {
    if (sessionStorage.getItem("qp-welcome")) return;
  } catch {}
  view = "welcome";
  sheet(
    `<form id="welcome" class="stack">
  <div class="welcome-brand">${wordmark}</div>
  <h2>Buyurtmangizni kim oladi?</h2>
  <p>Ma’lumotlaringiz savatda avtomatik to‘ladi. Ularni keyin o‘zgartirishingiz mumkin.</p>
  <div class="welcome-names"><label>Ism<input name="given" autocomplete="given-name" maxlength="34" required placeholder="Ismingiz"></label>
  <label>Familiya<input name="family" autocomplete="family-name" maxlength="35" required placeholder="Familiyangiz"></label></div>
  <label>Telefon raqami<input name="welcome_phone" type="tel" autocomplete="tel" inputmode="tel" required value="${esc(formatPhone(draft.phone))}" placeholder="+998 90 123 45 67"></label>
  <label class="row remember"><input type="checkbox" name="keep"> Shu qurilmada eslab qolish</label>
  <button class="full">Davom etish ${icon("arrow-right", 18)}</button>
  ${btn("close", "Hozircha menyuni ko‘rish", "plain guest")}</form>`,
    "welcome-sheet",
  );
}
function contactBlock() {
  const known =
    !editingRecipient &&
    draft.name &&
    /^\+998[1-9]\d{8}$/.test(draft.phone.replace(/[\s()-]/g, ""));
  const wasSaved = read("guest-contact", null);
  return known
    ? `<div class="row recipient">${icon("user-round", 18)}<span class="grow"><b>${esc(draft.name)}</b><small>${esc(formatPhone(draft.phone))}</small></span>${btn("edit-contact", "O‘zgartirish", "plain red")}</div>`
    : `<div class="stack recipient-form">${field("phone", "Telefon raqami", 24, 'required type="tel" autocomplete="tel" inputmode="tel"')}
    ${editingRecipient ? field("name", "Ism va familiya", 70, 'autocomplete="name"') : ""}
    ${!customerSession ? '<label class="row remember"><input type="checkbox" name="remember" ' + (draft.remember ? "checked" : "") + "> Keyingi buyurtmalar uchun saqlash</label>" : ""}
    ${!customerSession && wasSaved ? btn("forget-contact", "Saqlangan raqam va ismni o‘chirish", "plain red") : ""}</div>`;
}
function quickExtras() {
  const extra = products
    .filter(
      (p) =>
        p.is_available &&
        p.sizes.length === 1 &&
        !cart.some((line) => line.id === p.id),
    )
    .sort((a, b) => price(a) - price(b))
    .slice(0, 6);
  if (!extra.length) return "";
  return `<section class="suggest"><h3>Yana nimadir qo‘shamizmi?</h3><div class="rail">${extra.map((p) => btn("add:" + p.id, photo(p) + icon("plus", 16) + "<b>" + money(price(p)) + "</b><span>" + esc(p.name) + "</span>", "plain", "Qo‘shish · " + p.name)).join("")}</div></section>`;
}

function locationFields() {
  return `<div class="sizes">${btn("mode:delivery", icon("bike", 18) + "Yetkazish", draft.mode === "delivery" ? "active" : "", "", r.delivery ? "" : "disabled")}${btn("mode:pickup", icon("store", 18) + "Olib ketish", draft.mode === "pickup" ? "active" : "", "", r.pickup ? "" : "disabled")}</div>${draft.mode === "delivery" ? `${savedAddresses()}<div class="row address-pick">${field("address", "Yetkazish manzili", 250, 'required minlength="4" autocomplete="street-address" placeholder="Ko‘cha va uy raqami"')}${btn("map-location", icon("map", 18) + " Xarita", "light")}</div><div class="location-summary" ${draft.lat == null ? "hidden" : ""}><span><b>Tanlangan nuqta</b><small>${draft.lat != null ? Number(draft.lat).toFixed(5) + ", " + Number(draft.lng).toFixed(5) : ""}</small></span></div>` : '<div class="location-summary">' + icon("store", 18) + "<span><b>" + esc(r.name) + "</b><small>" + esc(r.address) + "</small></span></div>"}`;
}
let editing, editorFrom;
let disposeEditor;
function clearMaps() {
  disposeEditor?.();
  disposeEditor = null;

  locationMap?.destroy();
  locationMap = null;
}
let locationMap;
let locationReturnToCart = false;
function openLocationEditor() {
  editorFrom = dialog.open ? view : "";
  locationReturnToCart = editorFrom === "cart";
  clearMaps();
  editing = addressData();
  view = "location";
  const lat = Number(draft.lat ?? r.restaurantLat ?? QaroqchiMaps.center[1]);
  const lng = Number(draft.lng ?? r.restaurantLng ?? QaroqchiMaps.center[0]);
  sheet(
    `<div class="stack location-editor">
      <div class="row">${btn("location-back", icon("chevron-left"), "round", "Orqaga")}<h2>Yetkazish manzili</h2></div>
      <form id="place-form" class="place-form">${icon("search", 18)}<input id="place-search" maxlength="160" autocomplete="off" aria-label="Ko‘cha yoki uy raqamini kiriting" placeholder="Ko‘cha yoki uy raqamini kiriting" enterkeyhint="search">${btn("clear-place", icon("x", 16), "plain", "Qidiruvni tozalash")}</form>
      <div class="map-actions">${btn("gps-location", icon("navigation", 18) + "Joylashuvim", "light")}<a id="satellite" target="_blank" rel="noopener">Google Maps ${icon("arrow-up", 14)}</a></div>
      <small id="place-info" role="status"></small><div id="place-list"></div>${savedAddresses()}
      <div class="map-frame"><div id="location-map" class="map-editor"></div><div class="map-tools">
      ${btn("expand-map", icon("maximize", 18), "round", "Xaritani kengaytirish")}${btn("recenter", icon("locate-fixed", 18), "round", "Nuqtaga qaytish")}${btn("zoom-in", icon("plus", 18), "round", "Yaqinlashtirish")}${btn("zoom-out", icon("minus", 18), "round", "Uzoqlashtirish")}</div><small id="pin-readout"></small></div>
      <button type="button" class="plain red" id="alternate-map" hidden>Oddiy xaritada tanlash</button>
      ${field("address", "Tanlangan manzil", 250, 'required minlength="4" autocomplete="street-address" placeholder="Manzilni qo‘lda kiriting"')}
      <div class="address-extra">${field("apartment", "Uy yoki xonadon", 40, 'autocomplete="address-line2"')}${field("landmark", "Mo‘ljal", 160, 'autocomplete="off"')}</div>
      <label class="row"><input type="checkbox" name="save_address"> Manzilni ${customerSession ? "profilimda" : "shu qurilmada"} saqlash</label>
      <div class="sticky">${btn("confirm-location", "Manzilni tasdiqlash", "primary full")}</div></div>`,
    "map-dialog",
  );
  const root = $("#location-map"),
    alternate = $("#alternate-map"),
    input = $("#place-search"),
    info = $("#place-info"),
    list = $("#place-list"),
    address = $("[name=address]", dialog);
  if (address.value.startsWith("Xaritadagi nuqta:")) address.value = "";
  let manual = !!address.value,
    request,
    timer,
    version = 0,
    position,
    config,
    googleSearch = QaroqchiMaps.googleSearch();
  const coords = () => [editing.lng ?? lng, editing.lat ?? lat];
  const message = (t) =>
    (info.textContent =
      (config?.simulation && config.search ? "Sinov ma’lumotlari · " : "") + t);
  const cancel = () => {
    version++;
    clearTimeout(timer);
    request?.abort();
  };
  disposeEditor = () => {
    cancel();
    dialog.removeEventListener("cancel", escapeMap);
  };
  QaroqchiMaps.config().then((c) => {
    if (!root.isConnected) return;
    config = c;
    if (!c.search) input.placeholder = "Google Maps koordinatasi yoki havola";
    if (!c.search) address.placeholder = "Ko‘cha va uy yoki xaritada nuqta";
    message(
      !c.search
        ? "Xaritani suring yoki uyingizni bosing."
        : c.simulation
          ? "«Sinov» yoki «Namuna» deb yozing."
          : "Beruniy va yaqin hududlar",
    );
  });
  function readout() {
    $("#satellite").href =
      "https://www.google.com/maps/@?api=1&map_action=map&basemap=satellite&zoom=19&center=" +
      encodeURIComponent(coords().slice().reverse().join(","));
    $("#pin-readout").textContent =
      editing.lat == null
        ? ""
        : `Nuqta: ${editing.lat.toFixed(6)}, ${editing.lng.toFixed(6)}`;
  }
  async function choose(result, button) {
    cancel();
    const current = version;
    if (result.resolve) {
      message("Manzil aniqlanmoqda…");
      try {
        result = await result.resolve();
      } catch {
        if (current === version) message("Manzil topilmadi. Qo‘lda kiriting.");
        return;
      }
      if (!root.isConnected || current !== version) return;
    }
    manual = false;
    editing.lng = result.coords[0];
    editing.lat = result.coords[1];
    address.value = [result.street, result.city].filter(Boolean).join(", ");
    input.value = result.street;
    if (config.googleKey) list.replaceChildren();
    else
      for (const item of list.children)
        item.setAttribute("aria-pressed", item === button);
    readout();
    locationMap.setCoordinates(coords(), 19);
    message("Manzil tanlandi · " + address.value);
  }
  async function lookup(op) {
    cancel();
    const current = version;
    const cfg = await QaroqchiMaps.config();
    if (!root.isConnected || current !== version || !cfg.search) return;
    request = new AbortController();
    try {
      const query =
        op === "reverse"
          ? { op, coords: coords() }
          : { op, q: input.value.trim() };
      const results = cfg.googleKey
        ? await googleSearch(query)
        : await QaroqchiMaps.lookup(query, request.signal);
      if (!root.isConnected || current !== version) return;
      if (op === "reverse") {
        if (!manual)
          address.value = results.length
            ? [results[0].street, results[0].city].filter(Boolean).join(", ")
            : "";
        message(
          results.length
            ? "Nuqta yangilandi · " + address.value
            : "Nuqta tanlandi. Manzilni qo‘lda yozing.",
        );
        return;
      }
      list.replaceChildren();
      message(
        results.length
          ? "Manzilni tanlang"
          : "Topilmadi. Manzilni qo‘lda yozing.",
      );
      for (const result of results) {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "place-option";
        item.setAttribute("aria-pressed", "false");
        item.innerHTML =
          icon("map-pin", 17) +
          "<span>" +
          esc(result.street) +
          "<small>" +
          esc(result.city) +
          "</small></span>";
        item.onclick = () => choose(result, item);
        list.append(item);
      }
      if (cfg.googleKey && results.length) {
        const attribution = document.createElement("small");
        attribution.textContent = "Google Maps";
        list.append(attribution);
      }
      if (op === "forward" && results.length)
        choose(results[0], list.firstChild);
    } catch {
      if (root.isConnected && version === current)
        message("Qidiruv ishlamadi. Manzilni qo‘lda kiriting.");
    }
  }
  function pin([x, y]) {
    cancel();
    editing.lat = y;
    editing.lng = x;
    readout();
    list.replaceChildren();
    input.value = "";
    if (!manual) {
      address.value = "";
      message("Nuqta tanlandi. Kerak bo‘lsa, xaritani suring.");
      if (config?.search) timer = setTimeout(() => lookup("reverse"), 510);
    } else message("Nuqta yangilandi. Yozilgan manzilni tekshiring.");
  }
  address.oninput = () => {
    cancel();
    manual = !!address.value.trim();
    list.replaceChildren();
    input.value = "";
  };
  function importPoint() {
    const raw = input.value.trim();
    const url = /^https?:\/\//i.test(raw);
    let v = raw;
    if (url) {
      try {
        const link = new URL(raw);
        if (!/^(?:(?:www|maps)\.)?google\.(?:com|uz)$/.test(link.hostname))
          throw Error();
        const marker = raw.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/);
        v = marker
          ? marker.slice(1).join(",")
          : link.searchParams.get("q") || link.searchParams.get("query") || "";
      } catch {
        v = "";
      }
    }
    const pair = v.match(
      /^(-?\d{1,2}(?:\.\d+)?)\s*[,;]\s*(-?\d{1,3}(?:\.\d+)?)$/,
    );
    if (!pair && !url) return false;
    if (!pair || Math.abs(+pair[1]) > 85 || Math.abs(+pair[2]) > 180) {
      message(
        "Google Maps’da uyingizni bosib turing va koordinatani nusxalang.",
      );
      return true;
    }
    const point = [+pair[2], +pair[1]];
    pin(point);
    locationMap.setCoordinates(point, 19);
    return true;
  }
  input.onpaste = () => {
    setTimeout(() => {
      if (root.isConnected) importPoint();
    }, 0);
  };
  input.oninput = () => {
    cancel();
    list.replaceChildren();
    if (
      /^https?:/i.test(input.value.trim()) ||
      /^-?[\d.]+\s*[,;]/.test(input.value.trim())
    )
      return;
    if (config?.search && input.value.trim().length >= 2)
      timer = setTimeout(() => lookup("suggest"), 300);
  };
  $("#place-form").onsubmit = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (importPoint()) return;
    if (!config?.search) {
      address.value = input.value.trim();
      address.oninput();
      address.focus();
      return;
    }
    if (input.value.trim().length >= 2) lookup("forward");
  };
  $('[data-act="clear-place"]').onclick = () => {
    input.value = "";
    input.oninput();
    message("Ko‘cha yoki uy raqamini kiriting");
    input.focus();
  };
  function mount(openFreeMap = false) {
    locationMap?.destroy();
    alternate.hidden = true;
    locationMap = QaroqchiMaps.mount(root, {
      coords: coords(),
      editable: true,
      zoom: editing.lat == null ? 15 : 18,
      openFreeMap,
      onChange: pin,
      onPan: cancel,
      onYandex: () => {
        alternate.hidden = false;
      },
    });
    if (position) locationMap.locate(position);
  }
  alternate.onclick = () => mount(true);
  mount();
  readout();
  const expand = $('[data-act="expand-map"]');
  function expandMap() {
    const on = dialog.classList.toggle("expanded");
    expand.innerHTML = icon(on ? "minimize" : "maximize", 18);
    expand.setAttribute(
      "aria-label",
      on ? "Xaritani kichraytirish" : "Xaritani kengaytirish",
    );
    requestAnimationFrame(() => {
      locationMap?.resize();
      expand.focus({ preventScroll: true });
    });
  }
  function escapeMap(e) {
    if (dialog.classList.contains("expanded")) {
      e.preventDefault();
      expandMap();
    }
  }
  dialog.addEventListener("cancel", escapeMap);
  expand.onclick = expandMap;
  $('[data-act="recenter"]').onclick = () =>
    locationMap.setCoordinates(coords());
  $('[data-act="zoom-in"]').onclick = () => locationMap.zoom(1);
  $('[data-act="zoom-out"]').onclick = () => locationMap.zoom(-1);
  $('[data-act="gps-location"]').onclick = ({ currentTarget: b }) => {
    if (!navigator.geolocation)
      return toast("GPS mavjud emas. Manzilni yozing.");
    cancel();
    const id = version;
    const label = b.innerHTML;
    b.disabled = true;
    b.textContent = "Aniqlanmoqda…";
    const finish = () => {
      b.disabled = false;
      b.innerHTML = label;
      return b.isConnected && id === version;
    };
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        if (!finish()) return;
        position = [c.longitude, c.latitude];
        locationMap.locate(position, c.accuracy);
        locationMap.setCoordinates(position, c.accuracy > 250 ? 16 : 19);
        pin(position);
        if (Number.isFinite(c.accuracy))
          $("#pin-readout").textContent +=
            " · ±" + Math.ceil(c.accuracy) + " m";
        toast(
          c.accuracy > 100
            ? "GPS aniqligi past. Nuqtani xaritada tekshiring."
            : "Joylashuv aniqlandi",
        );
      },
      (err) => {
        if (finish())
          toast(
            (err.code === 1
              ? "Joylashuvga ruxsat berilmadi."
              : err.code === 3
                ? "GPS kutish vaqti tugadi."
                : "Joylashuv aniqlanmadi.") + " Manzilni yozing.",
          );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 },
    );
  };
}
function readyRecipient() {
  return (
    !!draft.name &&
    !editingRecipient &&
    /^\+998[1-9]\d{8}$/.test(draft.phone.replace(/[\s()-]/g, ""))
  );
}
function drawCart() {
  const detailsOpen = view === "cart" && !!$("#checkout details[open]");
  view = "cart";
  if (cart.length && draft.mode === "delivery") QaroqchiMaps.warm();
  const { items, sub, discount, fee, total, active } = totals();
  const needPoint =
    draft.mode === "delivery" && !draft.address && readyRecipient();
  const minimum = sub < r.minimum ? "Minimal buyurtma " + money(r.minimum) : "";
  const blocked =
    r.reason || minimum || !r[draft.mode] || items.some((x) => x.invalid);
  sheet(
    `<h2>Savat</h2>${
      !items.length
        ? empty("Savat bo‘sh")
        : `<form id="checkout" class="stack">${btn("clear", "Savatni bo‘shatish", "plain red clear")}${items.map(({ p, s, qty, price, invalid }, i) => `<div class="line row">${p ? photo(p) : ""}<div class="grow stack"><div class="between"><b>${esc(p?.name || "Mavjud emas")}</b>${btn("remove:" + i, icon("trash-2", 18), "plain red", "Olib tashlash")}</div>${invalid ? '<span class="red">Mavjud emas</span>' : `<small>1 dona · ${money(price)}</small>`}${p && (p.sizes.length > 1 || (!s && p.sizes.length)) ? `<select aria-label="O‘lcham" data-item="${i}">${!s ? "<option disabled selected>O‘lchamni tanlang</option>" : ""}${p.sizes.map((z) => `<option value="${z.id}" ${z === s ? "selected" : ""}>${esc(z.label)}</option>`).join("")}</select>` : esc(s?.label)}<div class="between">${counter(qty, i)}<b>${s ? money(price * qty) : "—"}</b></div></div></div>`).join("")}${locationFields()}${contactBlock()}
<details ${detailsOpen || promo || draft.code || draft.comment ? "open" : ""}><summary>Izoh yoki promokod qo‘shish</summary><div class="stack">
${editingRecipient || readyRecipient() ? "" : field("name", "Ism (ixtiyoriy)", 70, 'autocomplete="name"')}${field("comment", "Mo‘ljal yoki izoh", 500)}
<div class="row"><input name="code" maxlength="24" aria-label="Promokod" placeholder="Promokod" value="${esc(promo?.code || draft.code)}">${btn("promo", promo ? "Bekor qilish" : "Qo‘llash")}</div></div></details>${quickExtras()}<small>Naqd to‘lov</small>${promo && !active ? `<small class="warn">${sub < promo.min_subtotal ? "Minimal summa " + money(promo.min_subtotal) : "Tanlangan taomlar uchun kod amal qilmaydi"}</small>` : ""}<div class="between">Taomlar<b>${money(sub)}</b></div>${discount ? '<div class="between">Chegirma<b>−' + money(discount) + "</b></div>" : ""}<div class="between">${draft.mode === "pickup" ? "Olib ketish" : "Yetkazish"}<b>${deliveryPrice(fee)}</b></div><div class="sticky">${blocked ? '<small class="red">' + esc(reasonText(r) || minimum || "Tanlovni tekshiring") + "</small>" : ""}<button class="primary full" ${needPoint ? 'type="button" data-act="map-location"' : ""} ${blocked || busy ? "disabled" : ""}>${busy ? "Yuborilmoqda…" : needPoint ? "Davom etish" : "Buyurtma berish"} · ${money(total)}</button></div></form>`
    }`,
    "bottom-sheet drawer cart-sheet",
  );
}
const finished = (o) => ["done", "cancelled", "rejected"].includes(o.status);
function progress(o) {
  const pickup = o.mode === "pickup";
  const stages = [
    "Buyurtma qabul qilindi",
    "Tayyorlanmoqda",
    pickup ? "Olib ketishga tayyor" : "Yetkazib berilmoqda",
    pickup ? "Olib ketildi" : "Yetkazib berildi",
  ];
  const index = {
    new: 0,
    accepted: 0,
    preparing: 1,
    ready: pickup ? 2 : 1,
    delivering: 2,
    done: 3,
  }[o.status];
  if (index == null)
    return `<p class="red">${esc(o.cancel_reason || statusText(o))}</p>`;
  return `<ol class="journey" aria-label="Buyurtma holati">${stages
    .map((label, i) => {
      const complete = i < index || o.status === "done",
        current = i === index && !complete;
      return `<li class="${complete ? "complete" : current ? "current" : ""}" ${current ? 'aria-current="step"' : ""}><i>${complete ? icon("check", 13) : i + 1}</i>${label}</li>`;
    })
    .join("")}</ol>`;
}
function ticket(o, details = false) {
  const address = [o.address, o.entrance, o.apartment, o.landmark]
    .filter(Boolean)
    .join(" · ");
  return `<section class="ticket stack"><div class="between"><b>#${esc(o.order_number)}</b>${statusTag(o)}</div><small>${dateTime(o.created_at)} · ${o.mode === "delivery" ? "Yetkazish" : "Olib ketish"}</small>
 ${details ? "" : `<div class="between"><span>${esc(o.items.map((item) => item.qty + " × " + item.product_name).join(", "))}</span><strong>${money(o.total)}</strong></div>`}
 ${!finished(o) || details || o.status !== "done" ? progress(o) : ""}
 ${details ? `<p>${esc(o.customer_name)} · ${esc(o.phone)}</p>${address ? `<p>${esc(address)}</p>` : ""}${o.lat != null ? `<small>${o.lat}, ${o.lng}</small>` : ""}${o.comment ? `<p>${esc(o.comment)}</p>` : ""}${summary(o)}` : btn("ticket:" + o.id, "Buyurtma tafsilotlari " + icon("chevron-right", 16), "plain red")}
 ${o.status === "done" ? (o.review ? `<p>Bahoyingiz: ${o.review.rating}/5 · ${esc(o.review.comment)}</p>` : btn("review:" + o.id, icon("star", 18) + "Baholash", "light")) : ""}
 ${o.status === "new" ? btn("cancel:" + o.id, "Bekor qilish", "light") : ""}</section>`;
}
let ticketId;
function track(id) {
  const order = orders.find((o) => o.id === id);
  if (order) {
    view = "ticket";
    ticketId = id;
    sheet(
      `<h2>Buyurtma tafsilotlari</h2>${ticket(order, true)}<div class="sticky">${btn("history", "Buyurtmalarim", "light full")}</div>`,
      "bottom-sheet drawer details-sheet",
    );
    return;
  }
  view = "orders";
  const group = (title, items) =>
    items.length
      ? `<h3>${title}</h3>${items.map((o) => ticket(o)).join("")}`
      : "";
  sheet(
    `<h2>Buyurtmalarim</h2>${
      orders.length
        ? group(
            "Faol buyurtmalar",
            orders.filter((o) => !finished(o)),
          ) + group("Buyurtmalar tarixi", orders.filter(finished))
        : empty("Hozircha buyurtma yo‘q")
    }`,
    "bottom-sheet " + (orders.length ? "drawer history-sheet" : "empty-orders"),
  );
}
const ratings = [
  "Bahoni tanlang",
  "Juda yomon",
  "Qoniqarsiz",
  "Qoniqarli",
  "Yaxshi",
  "A’lo",
];
function rateOrder(id) {
  view = "review";
  sheet(
    `<form id="review" class="stack" data-id="${id}"><h2>Buyurtmani baholang</h2><fieldset class="stars"><legend class="sr-only">Baho</legend>${ratings
      .slice(1)
      .map(
        (name, i) =>
          `<label><input type="radio" class="sr-only" name="rating" value="${i + 1}" required aria-label="${i + 1}/5 · ${name}">${icon("star", 34)}</label>`,
      )
      .join(
        "",
      )}</fieldset><output aria-live="polite">${ratings[0]}</output><label>Fikringiz<textarea name="comment" maxlength="500" rows="3"></textarea></label><div class="sticky"><button class="primary full">Yuborish</button></div></form>`,
    "bottom-sheet review-sheet",
  );
}
function formatPhone(value) {
  const raw = value.replace(/\D/g, "");
  const digits = (
    raw.length === 9 && !value.startsWith("+") ? raw : raw.replace(/^998/, "")
  ).slice(0, 9);
  return (
    "+998 " +
    [
      digits.slice(0, 2),
      digits.slice(2, 5),
      digits.slice(5, 7),
      digits.slice(7),
    ]
      .filter(Boolean)
      .join(" ")
  );
}
dialog.addEventListener("input", (e) => {
  if (e.target.name === "welcome_phone") {
    e.target.value = formatPhone(e.target.value);
    return;
  }
  if (e.target.name === "customer_phone") {
    const input = e.target,
      pos = input.selectionStart,
      rest = input.value.slice(pos).replace(/\D/g, "").length;
    input.value = formatPhone(input.value);
    if (rest) {
      let i = input.value.length,
        n = rest;
      while (n && i > 5) if (/\d/.test(input.value[--i])) n--;
      input.setSelectionRange(i, i);
    }
    input.removeAttribute("aria-invalid");
    $("#phone-error").textContent = "";
  }
  const name = e.target.name;
  if (name && e.target.form?.id === "checkout") {
    if (name === "remember") {
      draft.remember = e.target.checked;
      return;
    }
    draft[name] = e.target.value;
    if (name === "address") {
      const cta = $("#checkout .sticky button");
      if (cta?.dataset.act === "map-location" && draft.address) {
        delete cta.dataset.act;
        cta.removeAttribute("type");
        cta.textContent = "Buyurtma berish · " + money(totals().total);
      }
      $(".location-summary", dialog).hidden = true;
      draft.entrance = draft.apartment = draft.landmark = "";
      if (draft.lat != null) {
        draft.lat = draft.lng = null;
        $(".location-summary small", dialog).textContent =
          "Yangi manzil uchun xaritadan nuqta tanlang";
        clearMaps();
        $("#checkout-map")?.remove();
      }
    }
    updateBadge();
  }
});
dialog.addEventListener("close", () => {
  if (dialog.open) return;
  if (view === "welcome") rememberWelcome();
  clearMaps();
  clearInterval(resendTimer);
  view = "";
  setNavigation();
});
dialog.addEventListener("change", (e) => {
  if (e.target.name === "rating") {
    const score = +e.target.value;
    $$(".stars label").forEach((el, i) =>
      el.classList.toggle("lit", i < score),
    );
    $("#review output").textContent = score + "/5 · " + ratings[score];
    return;
  }
  const i = e.target.dataset.item;
  if (i == null) return;
  const x = cart[i],
    sid = +e.target.value,
    match = cart.find((y) => y !== x && y.sizeId === sid);
  if (match && x.qty + match.qty > 50) {
    e.target.value = x.sizeId;
    return toast("Bir o‘lchamdan 50 tagacha qo‘shish mumkin.");
  }
  selected[x.id] = sid;
  save("sizes", selected);
  if (match) {
    match.qty += x.qty;
    cart.splice(i, 1);
  } else x.sizeId = sid;
  syncCart([by(x.id)]);
});
dialog.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  if (f.id === "welcome") {
    const given = f.elements.given.value.trim(),
      family = f.elements.family.value.trim();
    const phone = f.elements.welcome_phone.value.replace(/\D/g, "");
    if (!given || !family) return toast("Ism va familiyani kiriting");
    if (!/^998[1-9]\d{8}$/.test(phone))
      return toast("Telefon raqamini to‘liq kiriting");
    if (!customerSession) {
      preferredContact = { name: given + " " + family, phone: "+" + phone };
      Object.assign(draft, preferredContact);
      if (f.elements.keep.checked) save("guest-contact", preferredContact);
    }
    rememberWelcome();
    closeSheet();
    return;
  }
  if (f.id !== "checkout") {
    const button = $("button:not([type])", f);
    if (button?.disabled) return;
    try {
      if (f.id === "customer-phone") {
        loginPhone = f.customer_phone.value.replace(/\s/g, "");
        if (/^\d{9}$/.test(draft.phone.trim()))
          draft.phone = "+998" + draft.phone.trim();
        if (!/^\+998[1-9]\d{8}$/.test(loginPhone)) {
          $("#phone-error").textContent = "Masalan, +998 90 123 45 67";
          f.customer_phone.setAttribute("aria-invalid", "true");
          f.customer_phone.focus();
          return;
        }
        loginName = f.customer_name.value;
        return await requestOtp(button);
      }
      if (button) button.disabled = true;
      if (f.id === "customer-otp") {
        loginName = f.customer_name.value;
        await api("customer/verify", {
          phone: loginPhone,
          code: f.otp.value,
          name: loginName,
        });
        rememberOtp(null);
        await reloadIdentity();
        toast("Kirish muvaffaqiyatli");
      }
      if (f.id === "customer-profile") {
        await accountChange({ name: f.profile_name.value });
        draft.name = customerSession.name;
        profile();
        toast("Profil yangilandi");
      }
      if (f.id === "review") {
        button.textContent = "Yuborilmoqda…";
        await api("orders/" + f.dataset.id + "/review", {
          rating: +f.rating.value,
          comment: f.comment.value,
        });
        await refresh("orders");
        if (!f.isConnected) return;
        track();
        toast("Fikringiz uchun rahmat!");
      }
    } catch (err) {
      failure(err);
    } finally {
      if (button) button.disabled = false;
      if (f.id === "review") button.textContent = "Yuborish";
    }
    return;
  }
  if (busy) return;
  if (!liveMenu) {
    toast("Narxlar tekshirilmoqda. Savatingiz saqlandi.");
    if (!loadingMenu) void refresh("menu");
    return;
  }
  if (!navigator.onLine)
    return toast("Internet aloqasini tekshiring. Savat saqlandi.");
  if (promo && Date.parse(promo.expires_at) <= serverNow()) {
    promo = null;
    draft.code = "";
    drawCart();
    return toast("Promokod muddati tugadi. Summani qayta tekshiring.");
  }
  if (/^\d{9}$/.test(draft.phone.trim()))
    draft.phone = "+998" + draft.phone.trim();
  if (!/^\+998[1-9]\d{8}$/.test(draft.phone.replace(/[\s()-]/g, "")))
    return toast("Telefonni +998 XX XXX XX XX shaklida kiriting");
  const { items, active, total } = totals();
  if (
    !items.length ||
    items.some((x) => x.invalid) ||
    r.reason ||
    totals().sub < r.minimum ||
    !r[draft.mode]
  )
    return toast("Savatdagi tanlovni tekshiring.");
  const payload = {
    ...draft,
    name: draft.name.trim().length >= 2 ? draft.name.trim() : "Mehmon",
    items: items.map(({ id, sizeId, qty, price }) => ({
      id,
      sizeId,
      qty,
      price,
    })),
    total,
    promo: active?.code,
  };
  delete payload.code;
  delete payload.remember;
  if (payload.mode === "pickup") for (const k of addressKeys) delete payload[k];
  const fingerprint = JSON.stringify(payload);
  busy = true;
  const submit = $("#checkout .sticky button");
  submit.disabled = true;
  const label = submit.textContent;
  submit.textContent = "Yuborilmoqda…";
  f.inert = true;
  try {
    const digest = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(fingerprint),
        ),
      ),
    ).join("-");
    const last = read("attempt", {}),
      key = last.digest === digest ? last.key : crypto.randomUUID();
    save("attempt", { key, digest });
    await api("orders", { ...payload, key });
    if (!customerSession && draft.remember) {
      preferredContact = { name: draft.name, phone: draft.phone };
      save("guest-contact", preferredContact);
      if (draft.mode === "delivery") save("saved-address", addressData());
    }
    if (customerSession || preferredContact) {
      const person = customerSession || preferredContact;
      draft.name = person.name;
      draft.phone = person.phone;
    }
    draft.remember = false;
    editingRecipient = false;
    draft.comment = "";
    cart = [];
    promo = null;
    draft.code = "";
    save("cart", []);
    for (const { p } of items) syncProduct(p);
    save("attempt", null);
    updateBadge();
    closeSheet();
    toast("Buyurtma yuborildi");
    await refresh("orders");
    track();
  } catch (err) {
    failure(err);
    f.inert = false;
    submit.textContent = label;
    submit.disabled = false;
    if (err.status === 409) await refresh("menu");
    if (promo && err.status === 400 && /promokod/i.test(err.message)) {
      promo = null;
      draft.code = "";
      drawCart();
      failure(err);
    }
  } finally {
    busy = false;
    if (view === "cart" && dialog.open) drawCart();
  }
});
actions(async (a, x, y, b) => {
  const p = by(x);
  if (a === "edit-contact") {
    editingRecipient = true;
    drawCart();
    $("[name=phone]", dialog)?.focus();
    return;
  }
  if (a === "forget-contact") {
    save("guest-contact", null);
    preferredContact = null;
    draft.name = "";
    draft.phone = "+998 ";
    draft.remember = false;
    rememberWelcome();
    drawCart();
    return;
  }
  if (a === "check-menu") return refresh("menu");
  if (busy && ["add", "confirm", "qty", "remove", "clear", "size"].includes(a))
    return;
  if (a === "cart") {
    drawCart();
    dialog.scrollTop = 0;
  }
  if (a === "home" || a === "favorites" || a === "cat") {
    closeSheet();
    onlyFav = a === "favorites" && !onlyFav;
    cat = a === "cat" && !(cat === +x && b.closest("#cats")) ? +x : 0;
    query = "";
    $("#search").value = "";
    render();
    if (a === "cat" || b.closest(".empty")) {
      showCategories();
      $("#cats .primary")?.focus({ preventScroll: true });
      $("#cats .primary")?.scrollIntoView({
        block: "nearest",
        inline: "center",
      });
    } else window.scrollTo(0, 0);
  }
  if (a === "top") {
    window.scrollTo({
      top: 0,
      behavior: motion.matches ? "instant" : "smooth",
    });
  }
  if (a === "copy-promo") {
    try {
      await navigator.clipboard.writeText(x);
    } catch {
      return toast("Promokodni qo‘lda nusxalang · " + x);
    }
    toast("Promokod nusxalandi");
  }
  if (a === "use-promo") {
    promo = await api("promo/" + encodeURIComponent(x));
    draft.code = x;
    if (cart.length) drawCart();
    else {
      toast("Promokod tanlandi. Savatga taom qo‘shing");
      showCategories();
    }
  }
  if (a === "product") openProduct(x);
  if (a === "size") {
    if (!p) return;
    selected[p.id] = +y;
    save("sizes", selected);
    syncProduct(p);
    if (dialog.open) drawProduct();
  }
  if (a === "fav") {
    favorites.has(p.id) ? favorites.delete(p.id) : favorites.add(p.id);
    if (customerSession) {
      b.disabled = true;
      try {
        await accountChange({
          action: "favorite",
          id: p.id,
          enabled: favorites.has(p.id),
        });
      } catch (err) {
        favorites = new Set(customerSession.favorites);
        throw err;
      } finally {
        b.disabled = false;
      }
    } else save("fav", [...favorites]);
    if (onlyFav) render();
    for (const heart of $$('[data-act="fav:' + p.id + '"]')) {
      heart.classList.toggle("liked", favorites.has(p.id));
      heart.setAttribute("aria-pressed", favorites.has(p.id));
    }
  }
  if (a === "extra") {
    detail.extra.has(p.id) ? detail.extra.delete(p.id) : detail.extra.add(p.id);
    drawProduct();
  }
  if (a === "add" || a === "confirm") {
    const target = a === "confirm" ? by(detail.id) : p;
    if (
      selectedQty(target) + (a === "confirm" ? detail.qty : 1) > 50 ||
      (a === "confirm" &&
        [...detail.extra].some((id) => selectedQty(by(id)) >= 50))
    )
      return toast("Bir o‘lchamdan 50 tagacha qo‘shish mumkin.");
    if (a === "confirm") {
      add(by(detail.id), detail.qty);
      detail.extra.forEach((id) => add(by(id)));
      closeSheet();
    } else add(target);
    syncCart(
      a === "confirm" ? [target, ...[...detail.extra].map(by)] : [target],
    );
    toast("Savatga qo‘shildi");
  }
  if (a === "qty" && x.startsWith("p")) {
    const product = by(x.slice(1));
    const i = cart.findIndex(
      (line) => line.id === product.id && line.sizeId === size(product).id,
    );
    if (i < 0) return;
    x = i;
  }
  if (a === "qty" && x === "d") {
    detail.qty = Math.max(1, Math.min(50, detail.qty + Number(y)));
    drawProduct();
  } else if (["qty", "remove", "clear"].includes(a)) {
    const touched =
      a === "clear" ? cart.map((item) => by(item.id)) : [by(cart[x].id)];
    if (a === "clear") {
      if (!(await ask("Savat bo‘shatilsinmi?", "Bo‘shatish"))) return;
      cart = [];
      promo = null;
    } else if (
      a === "remove" ||
      (cart[x].qty = Math.min(50, cart[x].qty + Number(y))) === 0
    )
      cart.splice(+x, 1);
    syncCart(touched);
  }
  if (a === "orders") {
    track();
    dialog.scrollTop = 0;
    await refresh("orders");
  }
  if (
    a === "cancel" &&
    (await ask(
      "Buyurtmani bekor qilasizmi?",
      "Ha, bekor qilish",
      "Yo‘q, buyurtmani saqlash",
    ))
  ) {
    await api("orders/" + x + "/cancel", {});
    await refresh("orders");
  }
  if (a === "ticket") track(+x);
  if (a === "history") track();
  if (a === "review") rateOrder(+x);
  if (a === "profile") customerSession ? profile() : openCustomerAuth();
  if (a === "change-phone") openCustomerAuth(true);
  if (a === "customer-resend") {
    loginName = $("[name=customer_name]", dialog).value;
    await requestOtp(b);
  }
  if (a === "customer-logout") {
    await api("customer/logout", {});
    await reloadIdentity();
    toast("Profilingizdan chiqdingiz");
  }
  if (a === "location" || a === "map-location" || a === "gps")
    openLocationEditor();
  if (a === "address") {
    const address = customerSession.addresses.find((v) => v.id === +x);
    if (!address) return;
    const cartOpen =
      view === "cart" || (view === "location" && locationReturnToCart);
    useAddress(address);
    clearMaps();
    updateBadge();
    if (cartOpen) drawCart();
    else closeSheet();
    toast("Manzil tanlandi");
  }
  if (a === "forget" && (await ask("Manzil o‘chirilsinmi?", "O‘chirish"))) {
    await accountChange({ action: "remove-address", id: +x });
    b.closest(".row").remove();
    if (!customerSession.addresses.length) $(".saved-list", dialog)?.remove();
  }
  if (a === "confirm-location") {
    for (const key of ["address", "apartment", "landmark"])
      editing[key] = $("[name=" + key + "]", dialog).value.trim();
    if (
      !editing.address &&
      Number.isFinite(editing.lat) &&
      Number.isFinite(editing.lng)
    )
      editing.address =
        "Xaritadagi nuqta: " +
        editing.lat.toFixed(6) +
        ", " +
        editing.lng.toFixed(6);
    if (editing.address.length < 4) {
      dialog.classList.remove("expanded");
      $("[name=address]", dialog).focus();
      return toast("To‘liq manzilni kiriting");
    }
    if ($("[name=save_address]", dialog).checked) {
      b.disabled = true;
      try {
        if (customerSession)
          await accountChange({ ...editing, action: "address", consent: true });
        else save("saved-address", editing);
      } finally {
        b.disabled = false;
      }
    }
    if (!b.isConnected) return;
    useAddress(editing);
    clearMaps();
    updateBadge();
    if (locationReturnToCart) drawCart();
    else if (editorFrom === "profile") profile();
    else closeSheet();
    toast("Manzil tanlandi");
  }
  if (a === "location-back") {
    clearMaps();
    if (locationReturnToCart) drawCart();
    else if (editorFrom === "profile") profile();
    else closeSheet();
  }
  if (a === "mode") {
    draft.mode = x;
    updateBadge();
    drawCart();
  }
  if (a === "promo") {
    if (!promo && !draft.code?.trim()) return toast("Promokodni kiriting");
    if (promo) {
      promo = null;
      draft.code = "";
    } else promo = await api("promo/" + encodeURIComponent(draft.code || ""));
    drawCart();
  }
});
let liveMenu = false,
  loadingMenu = 0;
let generation = 0,
  orderGeneration = 0;
let nextMenu;
function scheduleMenu(data) {
  clearTimeout(nextMenu);
  const now = serverNow(),
    day = localStamp(now).slice(0, 10),
    r = data.restaurant;
  const times = [
    Date.parse(day + "T00:00+05:00") + 86400000,
    r.pause,
    r.busy,
    r.nextOpening,
    data.nextCampaign,
    ...[r.start, r.end].map((t) => Date.parse(day + "T" + t + "+05:00")),
    ...data.products.map((p) => p.stop_until),
  ];
  nextMenu = setTimeout(
    () => refresh("menu"),
    Math.min(...times.filter((t) => t > now)) - now + 100,
  );
}
async function refresh(event = "sync") {
  const id = event === "orders" ? generation : ++generation;
  const orderRequest = event === "menu" ? orderGeneration : ++orderGeneration;
  try {
    if (event === "sync" && customerSession) {
      const oldId = customerSession.id;
      const oldFav = JSON.stringify(customerSession.favorites);
      await refreshCustomer();
      if (oldId !== customerSession?.id) {
        closeSheet();
        topbar();
        render();
      } else if (oldFav !== JSON.stringify(customerSession.favorites)) render();
    }
    if (event !== "orders") {
      loadingMenu++;
      let data;
      try {
        data = await api("menu");
      } finally {
        loadingMenu--;
      }
      if (id !== generation) return;
      liveMenu = true;
      scheduleMenu(data);
      save("menu-preview-v1", { at: Date.now(), data });
      $("#menu-sync")?.remove();
      if (JSON.stringify(menu) !== JSON.stringify(data)) {
        if (promo && !busy) {
          try {
            promo = await api("promo/" + encodeURIComponent(promo.code));
          } catch (err) {
            if (err.status === 404) {
              promo = null;
              draft.code = "";
              toast(err.message);
            }
          }
        }
        if (id !== generation) return;
        const previousTotal = menu && totals().total;
        menu = data;
        r = data.restaurant;
        products = data.products;
        if (!r[draft.mode]) draft.mode = r.delivery ? "delivery" : "pickup";
        if (
          !$("#top .brand") ||
          $("#top .phone")?.textContent.trim() !== r.phones[0]
        )
          topbar();
        render();
        if (dialog.open && view === "cart" && !busy) {
          drawCart();
          if (previousTotal !== totals().total)
            toast("Summa yangilandi. Savatni tekshiring.");
        }
        if (dialog.open && view === "product") drawProduct();
      }
    }
    if (event !== "menu") {
      const list = await api("orders");
      if (orderRequest !== orderGeneration) return;
      if (JSON.stringify(list) !== JSON.stringify(orders)) {
        orders = list;
        if (dialog.open && view === "orders") track();
        if (dialog.open && view === "ticket") track(ticketId);
      }
    }
  } catch (err) {
    failure(err);
    if (menu && !liveMenu && $("#menu-sync"))
      $("#menu-sync").innerHTML = btn(
        "check-menu",
        "Menyuni yangilash",
        "light",
      );
    if (!menu) {
      $("#results").innerHTML = btn("retry", "Qayta urinish", "primary");
      $("footer").innerHTML =
        '<div class="footer-bottom"><div class="wrap">Qaroqchi Pizza <span class="clock">Beruniy <time id="beruniy"></time></span></div></div>';
      tickClock();
    }
  }
}
window.addEventListener("storage", (e) => {
  if (e.key === "qaroqchi-cart") {
    cart = read("cart", []);
    for (const p of products) syncProduct(p);
    updateBadge();
    if (dialog.open && view === "cart") drawCart();
  }
});
const viewport = window.visualViewport;
new ResizeObserver(([entry]) => {
  if (entry.contentRect.height)
    document.documentElement.style.setProperty(
      "--nav-height",
      entry.target.offsetHeight + "px",
    );
}).observe($("#mobile"));
function fitKeyboard() {
  if (!viewport) return;
  const keyboard = Math.max(
    0,
    innerHeight - viewport.height - viewport.offsetTop,
  );
  document.documentElement.style.setProperty("--keyboard", keyboard + "px");
  if (keyboard > 60 && dialog.classList.contains("bottom-sheet")) setTall(true);
  if (keyboard > 60 && dialog.contains(document.activeElement))
    document.activeElement.scrollIntoView({ block: "nearest" });
}
viewport?.addEventListener("resize", fitKeyboard);
viewport?.addEventListener("scroll", fitKeyboard);
new MutationObserver(setNavigation).observe(dialog, {
  attributes: true,
  attributeFilter: ["open", "class"],
});
$("#results").onclick = (e) => {
  if (e.target.dataset.act === "retry") location.reload();
};
// Guest identity, orders and account information always come from the server.
function previewMenu() {
  try {
    const embedded = JSON.parse($("#qp-preview")?.textContent || "null");
    const saved = read("menu-preview-v1", null);
    const entry = embedded?.at > (saved?.at || 0) ? embedded : saved;
    if (
      !entry ||
      Date.now() - entry.at > 86400000 ||
      entry.at > Date.now() + 300000
    )
      return;
    const data = entry.data;
    if (
      !Array.isArray(data?.products) ||
      !data.products.length ||
      !data.restaurant ||
      !Array.isArray(data.categories)
    )
      return;
    menu = data;
    products = data.products;
    r = data.restaurant;
    topbar();
    render();
    $("#message").insertAdjacentHTML(
      "afterbegin",
      '<small role="status" id="menu-sync">Narxlar tekshirilmoqda…</small>',
    );
  } catch {
    menu = r = null;
    products = [];
  }
}
previewMenu();
showWelcome();
const fresh = refresh("menu");
const identity = refreshCustomer().catch(failure);
Promise.all([identity, fresh]).then(async () => {
  if (customerSession && menu) render();
  await refresh("orders");
  stopEvents = connect("", refresh);
});
