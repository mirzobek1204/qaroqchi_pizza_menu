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
  slide = 0,
  heroTimer,
  heroSlides = [],
  heroPaused = false,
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
function topbar() {
  $("#top").innerHTML =
    brand +
    btn(
      "location",
      icon("map-pin") +
        '<span><small>Yetkazish manzili</small><b id="address"></b></span>' +
        icon("chevron-down", 16),
      "plain location",
    ) +
    `<label class="search">${icon("search")}<input type="search" id="search" placeholder="Taom izlash" aria-label="Taom izlash" value="${esc(query)}"></label>` +
    btn("favorites", icon("heart"), "round hearts", "Sevimlilar") +
    nav("orders", "clipboard-list", "Buyurtmalar") +
    nav("profile", "user-round", customerSession ? "Profilim" : "Kirish") +
    btn(
      "cart",
      icon("shopping-bag") + 'Savat<b class="badge"></b>',
      "primary cart",
      "Savat",
    );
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
    window.scrollTo(0, 0);
  };
}
function openCustomerAuth(change = false) {
  view = "auth";
  if (!change && lastOtp?.expires > Date.now()) {
    loginPhone = lastOtp.phone;
    otpDeadline = lastOtp.expires - 120000;
    return showOtp();
  }
  sheet(
    `<form id="customer-phone" class="stack"><h2>Telefon orqali kirish</h2><p>Kirish yoki ro‘yxatdan o‘tish uchun telefon raqamingizni tasdiqlang.</p>
    <label>Telefon raqami<input name="customer_phone" type="tel" autocomplete="tel" placeholder="+998 XX XXX XX XX" value="${esc(loginPhone || draft.phone)}" required></label>
    <label>Ismingiz (yangi mijozlar uchun)<input name="customer_name" maxlength="70" minlength="2" autocomplete="name" value="${esc(loginName)}"></label>
    ${manualSms ? `<small class="warn">${manualSms.available ? "Haqiqiy pullik SMS faqat bir marta yuboriladi. Raqamni tekshiring." : "SMS sinov limiti tugadi. Qayta yuborish o‘chirilgan."}</small>` : ""}
    <button class="primary full" ${manualSms?.available === false ? "disabled" : ""}>SMS kod yuborish</button><small>Mehmon sifatida ham buyurtma berishingiz mumkin.</small></form>`,
    "auth-dialog",
  );
}
async function requestOtp(button) {
  if (button.disabled || otpPending) return;
  if (lastOtp?.phone === loginPhone && lastOtp.expires - 120000 > Date.now())
    return openCustomerAuth();
  otpPending = true;
  button.disabled = true;
  const phone = loginPhone;
  try {
    const data = await api("customer/request-code", {
      phone,
      confirmSend: true,
    });
    if (manualSms) manualSms.available = false;
    rememberOtp({ phone, expires: Date.now() + 180000 });
    if (!dialog.open || !button.isConnected) return;
    otpDeadline = Date.now() + 60000;
    showOtp(data.devCode);
  } finally {
    otpPending = false;
    if (button.isConnected) button.disabled = false;
  }
}
function showOtp(devCode) {
  sheet(
    `<form id="customer-otp" class="stack"><h2>SMS kodni kiriting</h2><p>${esc(loginPhone)} · Kod 3 daqiqa amal qiladi.</p>
    <input name="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required aria-label="SMS kodi">
    ${devCode ? `<small class="warn">Mahalliy sinov kodi: ${esc(devCode)}</small>` : ""}
    <label>Ismingiz (yangi mijozlar uchun)<input name="customer_name" maxlength="70" minlength="2" value="${esc(loginName)}"></label>
    <button class="primary full">Tasdiqlash</button>
    ${manualSms ? "<small>Sinov limiti bir dona SMS. Qayta yuborish o‘chirilgan.</small>" : btn("customer-resend", "Qayta yuborish", "light") + btn("change-phone", "Raqamni o‘zgartirish", "plain")}</form>`,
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
  manualSms = state.manualSms;
  if (previous?.id !== customerSession?.id) {
    orders = [];
    promo = null;
    draft.phone = customerSession?.phone || "+998 ";
    draft.name = customerSession?.name || "";
    if (previous) {
      useAddress(null);
      draft.comment = "";
      loginPhone = loginName = "";
    }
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
  await refreshCustomer();
  closeSheet();
  topbar();
  render();
  await refresh();
  stopEvents = connect("", refresh);
}
const contacts = () =>
  `<div class="stack"><h3>Qaroqchi Pizza</h3><p>${esc(r.address)}</p><span>${icon("clock-3", 17)} ${r.start === r.end ? "Kun-u tun" : r.start + " – " + r.end}${r.minutes ? " · Tayyorlash " + r.minutes + " daqiqa" : ""}</span>${r.phones.map((n) => `<a href="tel:${esc(n.replace(/\s/g, ""))}">${icon("phone", 16)} ${esc(n)}</a>`).join("")}<div class="row">${["instagram", "telegram"].map((k) => (r[k] ? `<a href="${esc(r[k])}" rel="noopener" target="_blank">${k === "instagram" ? "Instagram" : "Telegram"}</a>` : "")).join("")}</div></div>`;
function updateBadge() {
  for (const b of $$(".badge")) {
    b.textContent = cart.reduce((n, x) => n + x.qty, 0);
    b.hidden = !cart.length;
  }
  $("#address").textContent =
    draft.mode === "pickup"
      ? "Olib ketish"
      : draft.address || "Manzilni tanlang";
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
function hero() {
  const fallback = [
    [
      "/assets/food/0.webp",
      "Issiq pitsa",
      "Yangi pishirilgan, cho‘ziluvchan pishloq bilan",
    ],
    [
      "/assets/food/15.webp",
      "Chizburger",
      "Yumshoq bulochka va shirali go‘sht",
    ],
    [
      "/assets/food/12.webp",
      "Grilda tayyorlangan doner",
      "Mazali go‘sht, yangi sabzavotlar",
    ],
    ["/assets/food/20.webp", "Yangi lavash", "Issiq, to‘yimli va tez tayyor"],
  ];
  const managed = (r.banners || [])
    .map((x) => ({ ...x, image: x.image || by(x.product)?.image }))
    .filter((x) => x.image)
    .slice(0, 8)
    .map((x, i) => [
      x.image,
      x.title || fallback[i % 4][1],
      x.subtitle || fallback[i % 4][2],
    ]);
  heroSlides = managed.length ? managed : fallback;
  slide = Math.max(0, Math.min(slide, heroSlides.length - 1));
  const layers = heroSlides
    .map(
      ([image], i) =>
        `<img class="hero-layer ${i === slide ? "active" : ""}" src="${esc(image)}" alt="" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}>`,
    )
    .join("");
  return `<section class="hero" id="hero" aria-roledescription="carousel" aria-label="Qaroqchi Pizza taqdimoti"><div class="hero-stage">${layers}</div><div class="hero-shade"></div><div class="copy"><span class="eyebrow">${icon("compass", 18)} HAQIQIY TA'M · QAROQCHI PIZZA</span><h1>Eng mazali taomlar <span>siz uchun!</span></h1><p>Sevimli taomingizni tanlang va bir necha qadamda buyurtma bering.</p>${btn("cat:0", "Menyuni ko‘rish " + icon("arrow-right", 18), "primary hero-cta")}<div class="hero-highlights"><span>${icon("bike", 16)} Tez yetkazib berish</span><span>${icon("badge-check", 16)} Sifatli mahsulotlar</span><span>${icon("chef-hat", 16)} Professional oshpazlar</span></div></div><div class="hero-controls"><div class="hero-progress">${heroSlides.map((_, i) => `<button type="button" data-act="slide:${i}" class="${i === slide ? "on" : ""}" aria-label="${i + 1}-slayd"><i></i></button>`).join("")}</div>${btn("prev-slide", icon("chevron-left"), "round", "Oldingi slayd")}${btn("next-slide", icon("chevron-right"), "round", "Keyingi slayd")}${btn("hero-pause", "Avto aylanishni to‘xtatish", "sr-only hero-pause", "Avto aylanishni to‘xtatish")}</div></section><section class="hero-caption"><b>${esc(heroSlides[slide][1])}</b><span>${esc(heroSlides[slide][2])}</span></section>`;
}
function campaignMarkup() {
  const campaigns = (menu?.campaigns || []).filter(
    (x) => x.public_announcement,
  );
  if (!campaigns.length) return "";
  return `<section class="campaigns" aria-label="Aksiyalar">${campaigns.map((c) => `<article class="campaign-card" data-expires="${esc(c.expires_at || "")}"><div><span class="eyebrow">MAXSUS TAKLIF</span><h2>${esc(c.title || "Qaroqchi Pizza aksiyasi")}</h2><p>${esc(c.description || c.label || "")}</p><small>${c.type === "percent" ? c.value + "% chegirma" : c.type === "fixed" ? money(c.value) + " chegirma" : "Yetkazish bepul"}${c.min_subtotal ? " · Min. " + money(c.min_subtotal) : ""}</small></div><div class="campaign-code"><b>${esc(c.code)}</b><button type="button" data-act="copy-promo:${esc(c.code)}">${icon("copy", 16)} Nusxalash</button><span class="campaign-countdown">Vaqt cheksiz</span></div><button type="button" class="gold campaign-use" data-act="use-promo:${esc(c.code)}">Hozir foydalanish</button></article>`).join("")}</section>`;
}
function startCampaignTimers() {
  clearInterval(promoCampaignTimer);
  const tick = () =>
    $$(".campaign-card").forEach((card) => {
      const end = Date.parse(card.dataset.expires);
      const out = $(".campaign-countdown", card);
      if (!out || !end) return;
      const left = Math.max(0, end - Date.now());
      if (!left) {
        card.remove();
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
  promoCampaignTimer = setInterval(tick, 1000);
}
function startHero() {
  clearInterval(heroTimer);
  const root = $("#hero");
  if (!root || heroSlides.length < 2) return;
  let paused = false;
  const advance = (next) => {
    slide = (next + heroSlides.length) % heroSlides.length;
    $$(".hero-layer", root).forEach((el, i) =>
      el.classList.toggle("active", i === slide),
    );
    $$(".hero-progress button", root).forEach((el, i) =>
      el.classList.toggle("on", i === slide),
    );
    const caption = $(".hero-caption");
    if (caption)
      caption.innerHTML = `<b>${esc(heroSlides[slide][1])}</b><span>${esc(heroSlides[slide][2])}</span>`;
  };
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
    heroTimer = setInterval(() => {
      if (!document.hidden && !dialog.open && !paused && !heroPaused)
        advance(slide + 1);
    }, 6000);
  root.addEventListener("mouseenter", () => {
    paused = true;
  });
  root.addEventListener("mouseleave", () => {
    paused = false;
  });
  root.addEventListener(
    "touchstart",
    (e) => {
      root.dataset.touchX = e.changedTouches[0].clientX;
    },
    { passive: true },
  );
  root.addEventListener(
    "touchend",
    (e) => {
      const start = Number(root.dataset.touchX),
        end = e.changedTouches[0].clientX;
      if (Math.abs(end - start) > 45) advance(slide + (end < start ? 1 : -1));
    },
    { passive: true },
  );
}
function sizes(p) {
  return p.sizes.length > 1
    ? `<div class="sizes">${p.sizes.map((s) => btn("size:" + p.id + ":" + s.id, esc(s.label), size(p) === s ? "active" : "", "", 'aria-pressed="' + (size(p) === s) + '"')).join("")}</div>`
    : "";
}
function card(p) {
  return `<article class="card">${fav(p)}${btn("product:" + p.id, photo(p) + `<h3>${esc(p.name)}</h3>`, "cover")}<p>${esc(text(p))}</p>${sizes(p)}<div class="between buy">${size(p) && p.is_available ? `<strong>${money(price(p))}</strong>${btn("add:" + p.id, icon("shopping-bag", 18) + "Savatga", "primary add-cta", "Savatga qo‘shish")}` : btn("product:" + p.id, p.is_available ? "Narxni so‘rang" : "Tugagan", "full")}</div></article>`;
}
function promoSection() {
  if (!r?.address) return "";
  return `<section class="promo-grid" aria-label="Qaroqchi Pizza afzalliklari"><div class="promo-main"><img src="/assets/banner.webp" alt="Issiq pitsa" loading="lazy"><div class="promo-copy"><span class="eyebrow">QAROQCHI PIZZA</span><h2>Har doim issiq va mazali!</h2><p>Har bir buyurtma siz uchun yangi va mehr bilan tayyorlanadi.</p>${btn("cat:0", "Menyuga o‘tish", "gold")}</div></div><div class="service-stack"><article><span class="service-icon">${icon("bike", 22)}</span><div><b>${r.delivery && !r.fee ? "Beruniy bo‘ylab bepul yetkazib berish" : "Tez tayyorlash"}</b><p>Har bir taomni buyurtmangizdan so‘ng tayyorlaymiz.</p></div></article><article><span class="service-icon">${icon("map-pin", 22)}</span><div><b>Bizning manzilimiz</b><p>${esc(r.address)}</p></div></article></div></section>`;
}
function captainSection() {
  const picks = products.filter((p) => p.is_featured && p.is_available);
  return picks.length
    ? `<h2 class="heading">${icon("crown", 28)} Kapitan tanlovi</h2><div class="rail picks">${picks.map(featured).join("")}</div>`
    : "";
}
function footerMarkup() {
  const cats = menu?.categories || [];
  const lat = Number(r.restaurantLat || 41.6900375),
    lng = Number(r.restaurantLng || 60.739171875);
  const yandex =
    QaroqchiMaps?.navigation(lat, lng, "yandex") ||
    `https://yandex.com/maps/?rtext=~${lat},${lng}&rtt=auto`;
  const google =
    QaroqchiMaps?.navigation(lat, lng, "google") ||
    `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  return `<div class="wrap footer-grid"><div class="footer-brand">${brand}<p>Sevimli taomlaringiz — har doim issiq va mazali!</p><div class="socials"><a href="${esc(r.instagram || "https://www.instagram.com/qaroqchi_pizza/")}" target="_blank" rel="noopener" aria-label="Instagram">${icon("camera", 19)}</a><a href="${esc(r.telegram || "https://t.me/qaroqchi_pizza")}" target="_blank" rel="noopener" aria-label="Telegram">${icon("send", 19)}</a></div></div><div><h3>Menyu</h3><div class="footer-links">${cats.map((c) => btn("cat:" + c.id, esc(c.name), "plain")).join("")}</div></div><div><h3>Aloqa</h3><div class="footer-links">${(r.phones || ["+998 91 261 30 00", "+998 91 260 30 00"]).map((n) => `<a href="tel:${esc(n.replace(/\s/g, ""))}">${icon("phone", 16)} ${esc(n)}</a>`).join("")}<span>${icon("clock-3", 16)} ${r.start === r.end ? "Kun-u tun" : esc(r.start + " — " + r.end)}</span><span class="availability-dot"><i></i>${r.reason ? "Hozir yopiq" : "Hozir ochiq"}</span></div></div><div class="location-card"><h3>Manzilimiz</h3><p>${icon("map-pin", 19)} ${esc(r.address)}</p><div class="footer-map" data-footer-map data-lat="${lat}" data-lng="${lng}"></div><div class="row map-actions"><a class="gold" href="${esc(yandex)}" target="_blank" rel="noopener">${icon("navigation", 17)} Yo‘nalish olish</a><a class="light" href="tel:${esc((r.phones?.[0] || "").replace(/\s/g, ""))}">${icon("phone", 17)} Qo‘ng‘iroq qilish</a></div><small>Yandex Maps · Google Maps navigatsiyasi</small></div></div><div class="wrap footer-bottom"><span>© ${new Date().getFullYear()} Qaroqchi Pizza. Barcha huquqlar himoyalangan.</span><a class="footer-google" href="${esc(google)}" target="_blank" rel="noopener">Google Maps</a><button type="button" class="scroll-top" data-act="top" aria-label="Yuqoriga qaytish">${icon("arrow-up", 17)}</button></div>`;
}
function render() {
  updateBadge();
  $(".hearts").classList.toggle("liked", onlyFav);
  $("#message").innerHTML = r.reason
    ? `<div class="warn">${esc(r.reason)} · ${r.start} – ${r.end}</div>`
    : r.delivery && !r.fee
      ? `<div class="delivery-note">${icon("bike", 19)} Beruniy bo‘ylab bepul yetkazib berish</div>`
      : "";
  clearInterval(heroTimer);
  clearInterval(promoCampaignTimer);
  $("#showcase").innerHTML = query || onlyFav ? "" : hero() + campaignMarkup();
  if (!query && !onlyFav) startCampaignTimers();
  if (!query && !onlyFav) startHero();
  $("#cats").innerHTML =
    btn("cat:0", icon("layout-grid", 18) + "Barchasi", !cat ? "primary" : "") +
    menu.categories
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
    `${!cat && !query && !onlyFav ? captainSection() + promoSection() : ""}${!cat && !query && !onlyFav && popular.length ? '<h2 class="heading">' + icon("flame") + ' Ko‘p buyurtma qilingan</h2><div class="rail picks">' + popular.map(featured).join("") + "</div>" : ""}<h2 class="heading">${esc(title)} <small>${list.length} ta</small>${query || onlyFav ? btn("home", "Tozalash", "plain red") : ""}</h2><div class="grid">${list.map(card).join("")}</div>${!list.length ? empty("Taom topilmadi") : ""}`;
  const nextFooter = footerMarkup();
  if (nextFooter !== footerContent) {
    footerMap?.destroy();
    footerContent = nextFooter;
    $("footer").innerHTML = nextFooter;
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
  `<div class="empty stack"><img src="/assets/logo.webp" alt=""><h3>${t}</h3>${btn("home", "Menyuga qaytish", "primary")}</div>`;
const counter = (n, id) =>
  `<div class="row counter">${btn("qty:" + id + ":-1", icon(n === 1 && id !== "d" ? "trash-2" : "minus", 17), "plain", "Kamaytirish")}<b>${n}</b>${btn("qty:" + id + ":1", icon("plus", 17), "plain", "Ko‘paytirish")}</div>`;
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
  const amount =
    (size(p) ? price(p) * detail.qty : 0) +
    extras.reduce((n, x) => n + (detail.extra.has(x.id) ? price(x) : 0), 0);
  sheet(
    `<div class="detail"><div class="visual">${photo(p)}${fav(p)}</div><div class="stack"><h2>${esc(p.name)}</h2><p>${esc(p.ingredients)}</p>${p.description ? "<p>" + esc(p.description) + "</p>" : ""}${sizes(p)}${size(p) && p.is_available ? `<div class="between">${counter(detail.qty, "d")}<h3>${money(price(p) * detail.qty)}</h3></div><b>Qo‘shimcha tanlang</b><div class="rail extras">${extras.map((x) => btn("extra:" + x.id, photo(x) + esc(x.name) + "<small>+" + money(price(x)) + "</small>", detail.extra.has(x.id) ? "picked" : "")).join("")}</div><b>Sizga ham yoqishi mumkin</b><div class="rail extras related">${related.map((x) => btn("product:" + x.id, photo(x) + esc(x.name) + "<small>" + money(price(x)) + "</small>")).join("")}</div>${btn("confirm", "Savatga · " + money(amount), "primary full confirm")}` : p.is_available && r.phones.length ? `<a class="btn primary" href="tel:${esc(r.phones[0])}">Narxni so‘rang</a>` : "Hozir mavjud emas"}</div></div>`,
    "product",
  );
}
function add(p, qty = 1) {
  if (!p?.is_available || !size(p)) return;
  const x = cart.find((x) => x.id === p.id && x.sizeId === size(p).id);
  if (x) x.qty = Math.min(50, x.qty + qty);
  else cart.push({ id: p.id, sizeId: size(p).id, qty });
}
function syncCart() {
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
    !(Date.parse(promo.expires_at) <= Date.now())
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
function locationFields() {
  return `<div class="sizes">${btn("mode:delivery", icon("bike", 18) + "Yetkazish", draft.mode === "delivery" ? "active" : "", "", r.delivery ? "" : "disabled")}${btn("mode:pickup", icon("store", 18) + "Olib ketish", draft.mode === "pickup" ? "active" : "", "", r.pickup ? "" : "disabled")}</div>${draft.mode === "delivery" ? `${savedAddresses()}<div class="location-summary">${icon("map-pin", 18)}<span><b>${esc(draft.address || "Manzil tanlanmagan")}</b><small>${draft.lat != null ? `Koordinata: ${Number(draft.lat).toFixed(5)}, ${Number(draft.lng).toFixed(5)}` : "Xaritadan nuqta tanlang yoki manzilni yozing"}</small></span></div>${btn("map-location", icon("map", 18) + (draft.address ? "Manzilni o‘zgartirish" : "Xaritada tanlash"), "light full")}${field("address", "Manzil", 250, 'required minlength="4" autocomplete="street-address"')}${field("apartment", "Uy yoki xonadon raqami", 40, 'autocomplete="address-line2"')}${field("landmark", "Mo‘ljal", 160, 'autocomplete="off"')}` : '<div class="location-summary">' + icon("store", 18) + "<span><b>Qaroqchi Pizza</b><small>" + esc(r.address) + "</small></span></div>"}`;
}
let checkoutMap, checkoutRoot, editing, editorFrom;
function clearMaps() {
  checkoutMap?.destroy();
  locationMap?.destroy();
  checkoutMap = locationMap = checkoutRoot = null;
}
let locationMap;
let locationReturnToCart = false;
function openLocationEditor() {
  editorFrom = dialog.open ? view : "";
  locationReturnToCart = editorFrom === "cart";
  clearMaps();
  editing = addressData();
  view = "location";
  const lat = Number(draft.lat ?? r.restaurantLat ?? 41.6900375);
  const lng = Number(draft.lng ?? r.restaurantLng ?? 60.739171875);
  sheet(
    `<div class="stack location-editor"><h2>Yetkazish manzili</h2><p class="muted">Pinni ko‘chiring yoki manzilni matn orqali kiriting. GPS faqat tugmani bosganingizda so‘raladi.</p>${savedAddresses()}<div id="location-map" class="map-editor"><div class="map-loading">Xarita tayyorlanmoqda…</div></div><small id="pin-readout"></small><button type="button" class="plain red" id="alternate-map" hidden>OpenFreeMap orqali tanlash</button>${field("address", "Manzil", 250, 'required minlength="4" autocomplete="street-address"')}${field("apartment", "Uy yoki xonadon raqami", 40, 'autocomplete="address-line2"')}${field("landmark", "Mo‘ljal", 160, 'autocomplete="off"')}<label class="row"><input type="checkbox" name="save_address"> Manzilni ${customerSession ? "profilimda" : "shu qurilmada"} saqlash</label>${btn("gps-location", icon("navigation", 18) + "Mening joylashuvim", "light full")}${btn("confirm-location", icon("check", 18) + "Joylashuvni tasdiqlash", "primary full")}</div>`,
    "map-dialog",
  );
  const mapRoot = $("#location-map");
  function pin([nextLng, nextLat]) {
    editing.lat = nextLat;
    editing.lng = nextLng;
    $("#pin-readout", dialog).textContent =
      `Nuqta: ${nextLat.toFixed(6)}, ${nextLng.toFixed(6)}`;
  }
  if (editing.lat != null) pin([lng, lat]);
  const alternate = $("#alternate-map", dialog);
  alternate.onclick = () => {
    locationMap.destroy();
    alternate.hidden = true;
    locationMap = QaroqchiMaps.mount(mapRoot, {
      coords: [editing.lng ?? lng, editing.lat ?? lat],
      editable: true,
      openFreeMap: true,
      onChange: pin,
    });
  };
  locationMap = QaroqchiMaps.mount(mapRoot, {
    coords: [lng, lat],
    editable: true,
    onChange: pin,
    onYandex: () => {
      alternate.hidden = false;
    },
  });
}
function mountCheckoutMap() {
  const root = $("#checkout-map", dialog);
  if (!root) {
    clearMaps();
    return;
  }
  if (checkoutRoot && checkoutMap) {
    root.replaceWith(checkoutRoot);
    return;
  }
  checkoutRoot = root;
  checkoutMap = QaroqchiMaps.mount(root, {
    coords: [draft.lng ?? r.restaurantLng, draft.lat ?? r.restaurantLat],
    restaurant: draft.lat == null,
    editable: false,
  });
}
function drawCart() {
  view = "cart";
  const { items, sub, discount, fee, total, active } = totals();
  const blocked = r.reason || !r[draft.mode] || items.some((x) => x.invalid);
  sheet(
    `<h2>Savat</h2>${!items.length ? empty("Savat bo‘sh") : `<form id="checkout" class="stack">${btn("clear", "Savatni bo‘shatish", "plain red clear")}${items.map(({ p, s, qty, price, invalid }, i) => `<div class="line row">${p ? photo(p) : ""}<div class="grow stack"><div class="between"><b>${esc(p?.name || "Mavjud emas")}</b>${btn("remove:" + i, icon("trash-2", 18), "plain red", "Olib tashlash")}</div>${invalid ? '<span class="red">Mavjud emas</span>' : ""}${p && p.sizes.length > 1 ? `<select aria-label="O‘lcham" data-item="${i}">${p.sizes.map((z) => `<option value="${z.id}" ${z === s ? "selected" : ""}>${esc(z.label)}</option>`).join("")}</select>` : esc(s?.label)}<div class="between">${counter(qty, i)}<b>${money(price * qty)}</b></div></div></div>`).join("")}<h3>Buyurtma ma’lumotlari</h3>${r.minutes ? "<small>Tayyorlash vaqti · " + r.minutes + " daqiqa</small>" : ""}${draft.mode === "delivery" ? '<div id="checkout-map" class="map-preview"><div class="map-loading">Xarita tayyorlanmoqda…</div></div>' : ""}${locationFields()}${field("name", "Ismingiz", 70, 'required minlength="2" autocomplete="name"')}${field("phone", "Telefon raqami", 24, 'required type="tel" autocomplete="tel"')}${field("comment", "Izoh", 500)}<label>To‘lov usuli<select name="payment"><option value="naqd">Naqd pul</option></select></label><div class="row"><input name="code" maxlength="24" aria-label="Promokod" placeholder="Promokod" value="${esc(promo?.code || draft.code)}">${btn("promo", promo ? "Bekor qilish" : "Qo‘llash")}</div>${promo && !active ? `<small class="warn">${sub < promo.min_subtotal ? "Minimal summa " + money(promo.min_subtotal) : "Tanlangan taomlar uchun kod amal qilmaydi"}</small>` : ""}<div class="between">Taomlar<b>${money(sub)}</b></div>${discount ? '<div class="between">Chegirma<b>−' + money(discount) + "</b></div>" : ""}<div class="between">${draft.mode === "pickup" ? "Olib ketish" : "Yetkazish"}<b>${deliveryPrice(fee)}</b></div>${blocked ? '<div class="warn">' + esc(r.reason || "Tanlovni tekshiring") + "</div>" : ""}<div class="sticky"><button class="primary full" ${blocked || busy ? "disabled" : ""}>Buyurtma berish · ${money(total)}</button></div></form>`}`,
    "drawer",
  );
  mountCheckoutMap();
}
function track() {
  view = "orders";
  sheet(
    `<h2>Buyurtmalarim</h2>${
      orders.length
        ? orders
            .map(
              (o) =>
                `<section class="ticket stack"><div class="between"><b>#${o.order_number}</b>${statusTag(o)}</div><small>${dateTime(o.created_at)} · ${o.mode === "delivery" ? "Yetkazish" : "Olib ketish"}</small>${
                  o.status === "cancelled"
                    ? "<p>" + esc(o.cancel_reason) + "</p>"
                    : `<ol>${steps(o)
                        .map(
                          (s, i) =>
                            `<li class="${i <= steps(o).indexOf(o.status) ? "reached" : ""}">${statusText(o, s)}</li>`,
                        )
                        .join("")}</ol>`
                }${summary(o)}${o.status === "done" ? (o.review ? `<p>Bahoyingiz: ${o.review.rating}/5 · ${esc(o.review.comment)}</p>` : btn("review:" + o.id, icon("star", 18) + "Baholash", "light")) : ""}${o.status === "new" ? btn("cancel:" + o.id, "Bekor qilish", "light") : ""}</section>`,
            )
            .join("")
        : empty("Hozircha buyurtma yo‘q")
    }`,
    "drawer",
  );
}
dialog.addEventListener("input", (e) => {
  if (e.target.name === "customer_phone") {
    const digits = e.target.value
      .replace(/\D/g, "")
      .replace(/^998/, "")
      .slice(0, 9);
    e.target.value = digits
      ? "+998 " +
        digits.replace(/(\d{2})(\d{3})(\d{2})(\d{2})/, "$1 $2 $3 $4").trim()
      : "+998 ";
  }
  const name = e.target.name;
  if (name && e.target.form?.id === "checkout") {
    draft[name] = e.target.value;
    if (name === "address") {
      $(".location-summary b", dialog).textContent =
        draft.address || "Manzil tanlanmagan";
      if (draft.lat != null) {
        draft.lat = draft.lng = null;
        $(".location-summary small", dialog).textContent =
          "Yangi manzil uchun xaritadan nuqta tanlang";
        clearMaps();
        mountCheckoutMap();
      }
    }
    updateBadge();
  }
});
dialog.addEventListener("close", () => {
  if (dialog.open) return;
  clearMaps();
  clearInterval(resendTimer);
  view = "";
});
dialog.addEventListener("change", (e) => {
  const i = e.target.dataset.item;
  if (i == null) return;
  const x = cart[i],
    sid = +e.target.value,
    match = cart.find((y) => y !== x && y.sizeId === sid);
  selected[x.id] = sid;
  save("sizes", selected);
  if (match) {
    match.qty = Math.min(50, x.qty + match.qty);
    cart.splice(i, 1);
  } else x.sizeId = sid;
  syncCart();
  render();
});
dialog.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  if (f.id !== "checkout") {
    const button = $("button:not([type])", f);
    if (button?.disabled) return;
    try {
      if (f.id === "customer-phone") {
        loginPhone = f.customer_phone.value.replace(/\s/g, "");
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
        await api("orders/" + f.dataset.id + "/review", {
          rating: +f.rating.value,
          comment: f.comment.value,
        });
        await refresh("orders");
        track();
        toast("Fikringiz uchun rahmat!");
      }
    } catch (err) {
      failure(err);
    } finally {
      if (button) button.disabled = false;
    }
    return;
  }
  if (busy) return;
  if (!/^\+998[1-9]\d{8}$/.test(draft.phone.replace(/[\s()-]/g, "")))
    return toast("Telefonni +998 XX XXX XX XX shaklida kiriting");
  const { items, active, total } = totals();
  const payload = {
    ...draft,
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
  if (payload.mode === "pickup") for (const k of addressKeys) delete payload[k];
  const fingerprint = JSON.stringify(payload);
  busy = true;
  const submit = $("#checkout button:not([type])");
  submit.disabled = true;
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
    cart = [];
    promo = null;
    draft.code = "";
    save("cart", []);
    save("attempt", null);
    updateBadge();
    closeSheet();
    toast("Buyurtma yuborildi");
    await refresh("orders");
    track();
  } catch (err) {
    failure(err);
    submit.disabled = false;
    if (err.status === 409) refresh("menu");
  } finally {
    busy = false;
  }
});
actions(async (a, x, y, b) => {
  const p = by(x);
  if (a === "cart") {
    drawCart();
    dialog.scrollTop = 0;
  }
  if (a === "home" || a === "favorites" || a === "cat") {
    closeSheet();
    onlyFav = a === "favorites" && !onlyFav;
    cat = a === "cat" ? +x : 0;
    query = "";
    $("#search").value = "";
    render();
    if (a === "cat") {
      $("#cats").scrollIntoView();
      $("#cats .primary").scrollIntoView({
        block: "nearest",
        inline: "center",
      });
    } else window.scrollTo(0, 0);
  }
  if (["slide", "prev-slide", "next-slide"].includes(a)) {
    const next = a === "slide" ? +x : slide + (a === "prev-slide" ? -1 : 1);
    slide = (next + heroSlides.length) % heroSlides.length;
    $("#showcase").innerHTML = hero() + campaignMarkup();
    startHero();
    startCampaignTimers();
  }
  if (a === "hero-pause") {
    heroPaused = !heroPaused;
    b.textContent = heroPaused
      ? "Avto aylanishni davom ettirish"
      : "Avto aylanishni to‘xtatish";
    b.setAttribute("aria-label", b.textContent);
  }
  if (a === "top") {
    window.scrollTo({ top: 0, behavior: "smooth" });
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
      $("#cats").scrollIntoView();
    }
  }
  if (a === "product") openProduct(x);
  if (a === "size") {
    selected[p.id] = +y;
    save("sizes", selected);
    render();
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
    render();
    if (dialog.open) drawProduct();
  }
  if (a === "extra") {
    detail.extra.has(p.id) ? detail.extra.delete(p.id) : detail.extra.add(p.id);
    drawProduct();
  }
  if (a === "add" || a === "confirm") {
    if (a === "confirm") {
      add(by(detail.id), detail.qty);
      detail.extra.forEach((id) => add(by(id)));
      closeSheet();
    } else add(p);
    syncCart();
    toast("Savatga qo‘shildi");
  }
  if (a === "qty" && x === "d") {
    detail.qty = Math.max(1, Math.min(50, detail.qty + Number(y)));
    drawProduct();
  } else if (["qty", "remove", "clear"].includes(a)) {
    if (a === "clear") {
      if (!confirm("Savat bo‘shatilsinmi?")) return;
      cart = [];
      promo = null;
    } else if (
      a === "remove" ||
      (cart[x].qty = Math.min(50, cart[x].qty + Number(y))) === 0
    )
      cart.splice(+x, 1);
    syncCart();
  }
  if (a === "orders") {
    await refresh("orders");
    track();
    dialog.scrollTop = 0;
  }
  if (a === "cancel" && confirm("Buyurtma bekor qilinsinmi?")) {
    await api("orders/" + x + "/cancel", {});
    await refresh("orders");
  }
  if (a === "review") {
    view = "review";
    sheet(
      `<form id="review" class="stack" data-id="${+x}"><h2>Buyurtmani baholang</h2><label>Baho<select name="rating" required><option value="">Tanlang</option>${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${"★".repeat(n)} · ${n}/5</option>`).join("")}</select></label><label>Fikringiz<textarea name="comment" maxlength="500" rows="4"></textarea></label><button class="primary">Yuborish</button></form>`,
    );
  }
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
  if (a === "forget" && confirm("Manzil o‘chirilsinmi?")) {
    await accountChange({ action: "remove-address", id: +x });
    b.closest(".row").remove();
    if (!customerSession.addresses.length) $(".saved-list", dialog)?.remove();
  }
  if (a === "confirm-location") {
    for (const key of ["address", "apartment", "landmark"])
      editing[key] = $("[name=" + key + "]", dialog).value.trim();
    if (editing.address.length < 4) return toast("To‘liq manzilni kiriting");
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
  if (a === "gps-location") {
    if (!navigator.geolocation) return toast("Bu qurilmada GPS mavjud emas");
    b.disabled = true;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!b.isConnected) return;
        editing.lat = coords.latitude;
        editing.lng = coords.longitude;
        locationMap?.setCoordinates([editing.lng, editing.lat]);
        $("#pin-readout", dialog).textContent =
          `Nuqta: ${editing.lat.toFixed(6)}, ${editing.lng.toFixed(6)}`;
        b.disabled = false;
        toast("Joylashuv aniqlandi");
      },
      (err) => {
        if (!b.isConnected) return;
        b.disabled = false;
        toast(
          err.code === 1
            ? "Joylashuvga ruxsat berilmadi. Manzilni yozing."
            : "Joylashuv aniqlanmadi. Manzilni yozing.",
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  }
  if (a === "mode") {
    draft.mode = x;
    updateBadge();
    drawCart();
  }
  if (a === "promo") {
    if (promo) {
      promo = null;
      draft.code = "";
    } else promo = await api("promo/" + encodeURIComponent(draft.code || ""));
    drawCart();
  }
});
let generation = 0;
async function refresh(event = "sync") {
  const id = ++generation;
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
      const data = await api("menu");
      if (id !== generation) return;
      if (JSON.stringify(menu) !== JSON.stringify(data)) {
        if (promo) {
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
        menu = data;
        r = data.restaurant;
        products = data.products;
        if (!r[draft.mode]) draft.mode = r.delivery ? "delivery" : "pickup";
        if (!$("#search")) topbar();
        render();
        if (dialog.open && view === "cart") drawCart();
        if (dialog.open && view === "product") drawProduct();
      }
    }
    if (event !== "menu") {
      const list = await api("orders");
      if (id !== generation) return;
      if (JSON.stringify(list) !== JSON.stringify(orders)) {
        orders = list;
        if (dialog.open && view === "orders") track();
      }
    }
  } catch (err) {
    failure(err);
    if (!menu)
      $("#results").innerHTML = btn("retry", "Qayta urinish", "primary");
  }
}
window.addEventListener("storage", (e) => {
  if (e.key === "qaroqchi-cart") {
    cart = read("cart", []);
    updateBadge();
    if (dialog.open && view === "cart") drawCart();
  }
});
$("#results").onclick = (e) => {
  if (e.target.dataset.act === "retry") location.reload();
};
refreshCustomer()
  .catch(failure)
  .finally(async () => {
    await refresh();
    stopEvents = connect("", refresh);
  });
