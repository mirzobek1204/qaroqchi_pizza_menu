let registrationRequired = true,
  deliveryQuote,
  quoteFingerprint,
  routeRequest = 0,
  routePending = false,
  routeError = "";
function routeKey() {
  return JSON.stringify([
    customerSession?.id,
    cart,
    draft.mode,
    draft.address,
    draft.lat,
    draft.lng,
    draft.phone,
    promo,
    useBonus,
    useBonus ? [wallet?.enabled, wallet?.balance, wallet?.cap] : null,
    r.fee,
    r.minimum,
    r.free,
    r.perKm,
    r.tiers,
    r.maxMeters,
    r.rounding,
    r.restaurantLat,
    r.restaurantLng,
    lines().map((x) => x.price),
  ]);
}
function needsRoute() {
  return draft.mode === "delivery" && r.routing;
}
function currentQuote() {
  return needsRoute() &&
    deliveryQuote?.expires > serverNow() &&
    routeKey() === quoteFingerprint
    ? deliveryQuote
    : null;
}
function invalidateRoute() {
  deliveryQuote = null;
  routeRequest++;
  routePending = false;
  routeError = "";
}
async function reviewDelivery(f, items, active) {
  if (routePending) return;
  const seq = ++routeRequest,
    fingerprint = routeKey(),
    bonus = totals().bonus;
  deliveryQuote = null;
  routePending = true;
  routeError = "";
  const button = f.querySelector("button:not([type])");
  button.disabled = true;
  button.textContent = "Yo‘l masofasi hisoblanmoqda…";
  try {
    const result = await api("delivery/quote", {
      mode: draft.mode,
      lat: draft.lat,
      lng: draft.lng,
      address: draft.address,
      phone: draft.phone,
      promo: active?.code,
      bonus,
      items: items.map(({ id, sizeId, qty, price }) => ({
        id,
        sizeId,
        qty,
        price,
      })),
    });
    if (
      seq !== routeRequest ||
      !f.isConnected ||
      step !== 2 ||
      fingerprint !== routeKey()
    )
      return;
    if (result.discount !== totals().discount)
      throw Error("Chegirma o‘zgardi. Savatni qayta tekshiring.");
    deliveryQuote = result;
    quoteFingerprint = fingerprint;
    step = 3;
  } catch (e) {
    if (seq === routeRequest && fingerprint === routeKey())
      routeError =
        e.status === 503 || !e.status
          ? "Yo‘l masofasini hisoblab bo‘lmadi. Qayta urinib ko‘ring."
          : e.message;
  } finally {
    if (seq === routeRequest) {
      routePending = false;
      if (view === "cart" && dialog.open) drawCart();
    }
  }
}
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
  orderCache = read("orders-cache", null),
  orders = Array.isArray(orderCache)
    ? orderCache
    : Array.isArray(orderCache?.orders)
      ? orderCache.orders
      : [],
  orderCacheOwner = Array.isArray(orderCache) ? "guest" : orderCache?.owner,
  view = "",
  busy = false,
  promo = null;
let promoCampaignTimer;
let customerSession = null,
  wallet = null,
  useBonus = false;
async function loadWallet() {
  const id = customerSession?.id;
  if (!id) return;
  const state = await api("wallet");
  if (customerSession?.id !== id) return;
  wallet = state;
  if (view === "cart" && dialog.open && !busy) drawCart();
  if (view === "profile" && dialog.open) profile();
}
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
  invalidateRoute();
  for (const key of addressKeys) draft[key] = data?.[key] ?? emptyAddress[key];
  draft.mode = "delivery";
}
function addressData() {
  return Object.fromEntries(addressKeys.map((k) => [k, draft[k]]));
}
// Drafts stay in memory until the customer explicitly saves an address.
useAddress(read("saved-address", null));
let savedContact = read("guest-contact", null);
if (savedContact) {
  draft.name = savedContact.name;
  draft.phone = savedContact.phone;
}
let guestBook = read("address-book", []);
if (!guestBook.length && draft.address)
  guestBook = [{ ...addressData(), id: 1, label: "Uy" }];
let defaultRecipient = { name: draft.name, phone: draft.phone };
const hasPhone = (phone) =>
  /^\+998[1-9]\d{8}$/.test(phone.replace(/[\s()-]/g, ""));
function saveRecipient() {
  defaultRecipient = savedContact = { name: draft.name, phone: draft.phone };
  save("guest-contact", savedContact);
}
// The installed 3.0 server has no registration endpoint. The contact is
// never an authenticated account. Only the server may supply a session.
let oldServer = false,
  canImportOrders = false,
  localContact = null;
const validContact = (c) =>
  typeof c?.name === "string" &&
  c.name
    .trim()
    .split(/\s+/)
    .filter((x) => /\p{L}/u.test(x)).length >= 2 &&
  typeof c.phone === "string" &&
  hasPhone(c.phone);
function welcome(first = true) {
  view = first ? "welcome" : "contact";
  const prefill = !first || (oldServer && !!savedContact);
  const [given, ...rest] = (prefill ? draft.name : "").split(" ");
  sheet(
    `<form id="welcome" class="stack" novalidate>
  <img tabindex="-1" autofocus src="/assets/logo.webp" width="86" height="86" alt="Qaroqchi Pizza">
  <div><h2>${first ? "Xush kelibsiz!" : "Ma’lumotlarim"}</h2>
  <p>${first ? "Buyurtmani tezroq rasmiylashtirish uchun ma’lumotlaringizni kiriting." : "Bu ma’lumotlar faqat buyurtma uchun ishlatiladi."}</p></div>
  <label>Ism<input name="given" autocomplete="given-name" maxlength="35" value="${esc(given)}" placeholder="Ismingiz" enterkeyhint="next"></label>
  <label>Familiya<input name="family" autocomplete="family-name" maxlength="34" value="${esc(rest.join(" "))}" placeholder="Familiyangiz" enterkeyhint="next"></label>
  <label>Telefon raqami<input type="tel" name="phone" autocomplete="tel" inputmode="numeric" value="${esc(formatPhone(prefill ? draft.phone : ""))}" enterkeyhint="done"></label>
  ${oldServer ? "<small>Hozircha bu ma’lumotlar faqat shu qurilmada ishlatiladi va buyurtma bilan yuboriladi.</small>" : ""}
  ${registrationRequired && !oldServer ? "" : `<label class="remember"><input name="remember" type="checkbox" ${savedContact ? "checked" : ""}>Ism va telefonimni shu qurilmada saqlash</label>`}
  ${canImportOrders ? `<label class="remember"><input name="previous" type="checkbox">Shu qurilmada shu raqam bilan berilgan avvalgi buyurtmalarimni profilga qo‘shish</label>` : ""}
  <small id="welcome-error" role="alert" class="red"></small>
  <button class="sun full">${first ? "Davom etish" : "Tasdiqlash"} ${icon("arrow-right", 19)}</button>
  ${oldServer ? (!first ? btn("erase-local", "Qurilmadagi ma’lumotlarni o‘chirish", "plain red") : "") : registrationRequired ? `<details><summary>Profilni tiklash</summary><label>Bir martalik tiklash kaliti<input name="recovery" type="password" autocomplete="off"></label>${btn("restore-profile", "Profilni tiklash", "light full")}</details>` : first ? btn("browse", "Mehmon sifatida davom etish", "plain guest") : btn("erase-local", "Qurilmadagi ma’lumotlarni o‘chirish", "plain red")}
  </form>`,
    first ? "welcome first" : "welcome",
  );
  if (first && registrationRequired) {
    dialog.dataset.locked = "true";
    $(".close", dialog)?.remove();
  }
}
async function finishWelcome(f) {
  if (registrationRequired && !f) return;
  if (f) {
    const given = f.given.value.trim(),
      family = f.family.value.trim();
    const invalid = !/\p{L}/u.test(given)
      ? f.given
      : !/\p{L}/u.test(family)
        ? f.family
        : !hasPhone(f.phone.value)
          ? f.phone
          : null;
    if (invalid) {
      $("#welcome-error").textContent =
        invalid === f.phone
          ? "9 xonali raqam kiriting. Masalan, 90 123 45 67"
          : invalid === f.given
            ? "Ismingizni kiriting"
            : "Familiyangizni kiriting";
      invalid.focus();
      return;
    }
    draft.name = given + " " + family;
    draft.phone = f.phone.value;
    defaultRecipient = { name: draft.name, phone: draft.phone };
    if (oldServer) {
      localContact = { ...defaultRecipient };
      if (f.remember.checked) saveRecipient();
      else {
        savedContact = null;
        save("guest-contact", null);
      }
      try {
        sessionStorage.setItem("qp-30-contact", JSON.stringify(localContact));
      } catch {}
      delete dialog.dataset.locked;
      closeSheet();
      if (!identityReady) await boot();
      return;
    }
    if (registrationRequired) {
      const submit = f.querySelector("button.sun");
      if (submit.disabled) return;
      submit.disabled = true;
      try {
        await api("customer/register", {
          given,
          family,
          phone: draft.phone,
          importOrders: f.previous?.checked === true,
        });
        save("identity-change", Date.now());
        location.reload();
      } catch (e) {
        $("#welcome-error").textContent = e.message;
        submit.disabled = false;
      }
      return;
    }
    if (f.remember.checked) saveRecipient();
  }
  save("welcomed", true);
  closeSheet();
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
      (a === "cart"
        ? '<b class="badge cart-badge"></b>'
        : a === "orders"
          ? '<b class="badge order-badge" aria-live="polite"></b>'
          : ""),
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
    nav(
      "profile",
      "user-round",
      customerSession ? "Profilim" : oldServer ? "Ma’lumotlarim" : "Kirish",
    ) +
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
    <button class="primary full" ${manualSms?.available === false ? "disabled" : ""}>SMS kod yuborish</button>${guestAction()}${btn("contact", "Ma’lumotlarimni tahrirlash", "light")}</form>`,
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
  canImportOrders =
    state.registrationRequired === true && state.canImportOrders === true;
  oldServer =
    navigator.userAgent.includes(
      "QaroqchiPizza/2.0.3 (com.qaroqchipizza.app)",
    ) &&
    !Object.hasOwn(state, "registrationRequired") &&
    Object.hasOwn(state, "customer") &&
    state.otpRules?.lifetime === 180 &&
    state.otpRules?.resend === 60;
  if (oldServer && state.customer === null) {
    try {
      localContact ??= JSON.parse(sessionStorage.getItem("qp-30-contact"));
    } catch {}
    if (!validContact(localContact) && validContact(savedContact))
      localContact = savedContact;
    if (!identityReady && validContact(localContact)) {
      defaultRecipient = { name: localContact.name, phone: localContact.phone };
      Object.assign(draft, defaultRecipient);
    }
  } else {
    localContact = null;
    try {
      sessionStorage.removeItem("qp-30-contact");
    } catch {}
  }
  registrationRequired = state.registrationRequired !== false;
  customerSession = state.customer;
  if (
    registrationRequired &&
    !customerSession &&
    !(oldServer && validContact(localContact))
  ) {
    identityReady = false;
    orders = [];
    orderCacheOwner = null;
    save("orders-cache", null);
    if (menu) {
      location.reload();
      return;
    }
    welcome();
    return;
  }
  if (!previous && customerSession) {
    draft.name = customerSession.name;
    draft.phone = formatPhone(customerSession.phone);
    defaultRecipient = { name: draft.name, phone: draft.phone };
    useAddress(customerSession.addresses[0]);
  }

  identityReady = true;
  const owner = customerSession?.id ?? "guest";
  if (orderCacheOwner && orderCacheOwner !== owner) {
    orders = [];
    save("orders-cache", { owner, orders });
  }
  orderCacheOwner = owner;
  favorites = new Set(customerSession?.favorites || read("fav", []));
  otpRules = state.otpRules || otpRules;
  manualSms = state.manualSms;
  if (previous && previous.id !== customerSession?.id) {
    orders = [];
    save("orders-cache", { owner, orders });
    wallet = null;
    useBonus = false;
    if (customerSession) void loadWallet().catch(failure);
    promo = null;
    defaultRecipient = customerSession
      ? {
          name: customerSession.name,
          phone: formatPhone(customerSession.phone),
        }
      : savedContact || { name: "", phone: "+998 " };
    Object.assign(draft, defaultRecipient, { remember: false });
    if (customerSession && view === "welcome") {
      save("welcomed", true);
      closeSheet();
    }
    if (previous) {
      useAddress(guestBook[0]);
      draft.comment = "";
      loginPhone = loginName = "";
    }
    if (customerSession) {
      useAddress(customerSession.addresses?.[0]);
      draft.comment = "";
      draft.code = "";
    }
    if (menu) {
      if (view === "cart") drawCart();
      topbar();
      render();
    }
  }
}
async function accountChange(body) {
  customerSession = (await api("customer/profile", body)).customer;
  identityRequest++;
}
function savedAddresses() {
  const list = customerSession
    ? customerSession.addresses.map((a) => ({
        ...a,
        label:
          a.label ||
          read("address-label-" + customerSession.id + "-" + a.id, ""),
      }))
    : guestBook;
  return list.length
    ? `<div class="stack saved-list"><h3>Saqlangan manzillar</h3>${list.map((a) => `<div class="row">${btn("address:" + a.id, icon("map-pin", 17) + esc([a.label, a.address, a.apartment, a.landmark].filter(Boolean).join(" · ")), "grow light")}${btn("edit-address:" + a.id, icon("pen-line", 16), "round", "Tahrirlash")}${btn("forget:" + a.id, icon("trash-2", 17), "round", "O‘chirish")}</div>`).join("")}</div>`
    : "";
}
function profile() {
  view = "profile";
  sheet(
    `<div class="stack account"><div class="row"><b class="avatar">${esc(
      customerSession.name
        .split(/\s+/)
        .map((x) => x[0])
        .slice(0, 2)
        .join("")
        .toUpperCase(),
    )}</b><h2>Profil va sozlamalar</h2></div>${wallet ? `<details class="stack"><summary>Bonus · ${money(wallet.balance)}</summary>${wallet.history.map((x) => `<p>${esc(localStamp(x.at))} · ${esc(x.kind)} · ${money(x.amount)} ${x.expires ? " · " + esc(localStamp(x.expires)) : ""}</p>`).join("") || "Hozircha bonus yo‘q"}</details>` : ""}<form id="customer-profile" class="stack"><label>Telefon raqami<input name="profile_phone" type="tel" autocomplete="tel" value="${esc(customerSession.phone)}" ${oldServer || customerSession.verified ? "readonly" : ""}></label><label>Ism va familiya<input name="profile_name" maxlength="70" required minlength="2" value="${esc(customerSession.name)}"></label><button class="primary">Saqlash</button></form>
  ${savedAddresses()}${btn("location", icon("map-pin") + "Manzil qo‘shish")}
  ${btn("orders", icon("clipboard-list") + "Buyurtmalarim")}
  ${btn("favorites", icon("heart") + "Sevimlilar")}
  <details><summary>Faol promokodlar</summary>${
    activeOffers()
      .map(
        (o) =>
          "<p>" + esc(o.code) + (o.title ? " · " + esc(o.title) : "") + "</p>",
      )
      .join("") || "Hozircha mavjud emas"
  }</details>
 ${oldServer ? "" : `<details><summary>Bildirishnomalar</summary><form id="preferences" class="stack"><label><input type="checkbox" name="orders" ${customerSession.preferences?.orders !== false ? "checked" : ""}> Buyurtma holati</label><label><input type="checkbox" name="promos" ${customerSession.preferences?.promos ? "checked" : ""}> Aksiyalar</label><button>Saqlash</button></form></details>`}
 <details><summary>Til va ilova haqida</summary><p>O‘zbek tili · Qaroqchi Pizza · Beruniy</p><p>Sayt 3.1.0 · ${esc(navigator.userAgent.match(/QaroqchiPizza\/[\d.]+/)?.[0] || "Brauzer")}</p>${btn("check-version", "APK yangilanishini tekshirish", "light")}<p id="update-status"></p></details>
 <details><summary>Maxfiylik va yordam</summary><p>Ism, raqam va manzil buyurtmaga xizmat ko‘rsatish uchun saqlanadi. Xarita va yo‘lni hisoblash uchun nuqta Google xizmatlariga yuboriladi.${oldServer ? "</p>" : ` Profilni boshqa qurilmada ochish uchun bir martalik kalit oling va uni maxfiy saqlang. Yangi kalit avvalgisini bekor qiladi.</p>${btn("recovery-key", "Tiklash kalitini olish", "light")}<output id="recovery-key"></output>`}</details>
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
  const cartCount = cart.reduce((n, x) => n + x.qty, 0),
    active = activeOrderCount();
  for (const b of $$(".cart-badge")) {
    b.textContent = cartCount;
    b.hidden = !cart.length;
  }
  for (const button of $$("#top .orders, #mobile .orders")) {
    const live = active > 0;
    button.classList.toggle("has-active", live);
    button.setAttribute(
      "aria-label",
      live ? `Buyurtmalar, ${active} ta faol` : "Buyurtmalar",
    );
    const badge = $(".order-badge", button);
    if (badge) {
      badge.textContent = active;
      badge.hidden = !live;
    }
  }
}
const activeOrderCount = () =>
  orders.filter(
    (o) => !["done", "cancelled", "rejected", "refunded"].includes(o.status),
  ).length;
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

function activeOffers() {
  return (menu?.campaigns || []).filter(
    (c) => c.public_announcement && !(Date.parse(c.expires_at) <= serverNow()),
  );
}
const promoKey = (c) => c.id + "-" + c.revision;
function promoSpotlight() {
  const root = $("#promo-spotlight");
  if (!root) return;
  const campaigns = activeOffers();
  root.hidden = !campaigns.length;
  if (!campaigns.length) {
    root.innerHTML = "";
    return;
  }
  const c = campaigns[0];
  const discount =
    c.type === "percent"
      ? c.value + "% chegirma"
      : c.type === "fixed"
        ? money(c.value) + " chegirma"
        : "Yetkazish bepul";
  const content = `<div class="promo-spotlight-info">${icon("tag", 23)}<div><b>${esc(discount)} · ${esc(c.code)}</b><small>${c.min_subtotal ? "Kamida " + money(c.min_subtotal) + " · " : ""}Har bir raqamga 1 marta</small></div></div><div class="promo-spotlight-actions">${btn("use-promo:" + c.code, "Qo‘llash", "gold")}${btn("show-promos", campaigns.length > 1 ? "Barcha (" + campaigns.length + ")" : "Batafsil", "plain")}</div>`;
  if (
    root.dataset.promo !== promoKey(c) + ":" + campaigns.length ||
    root.innerHTML === ""
  ) {
    root.dataset.promo = promoKey(c) + ":" + campaigns.length;
    root.innerHTML = content;
  }
}
function campaignMarkup() {
  const campaigns = activeOffers();
  if (!campaigns.length) return "";
  const unread = campaigns.filter(
    (c) =>
      promoNotifications() && c.announce && !read("seen-" + promoKey(c), false),
  );
  const current = unread[0];
  return `<section class="offers-zone" aria-label="Faol aksiyalar"><div class="between"><h2>Faol aksiyalar</h2>${campaigns.length > 1 ? btn("slide-promo", "Keyingi " + icon("chevron-right", 16), "light") : ""}</div>
 ${current ? `<div class="announcement row" role="status">${icon("bell-ring")}<b class="grow">${unread.length} yangi aksiya · ${esc(current.title || current.code)}</b>${btn("dismiss-promo:" + promoKey(current), icon("x"), "round", "Xabarni yopish")}</div>` : ""}
 <div class="campaigns">${campaigns
   .map((c) => {
     const food = products.find(
       (p) =>
         p.image &&
         p.is_available &&
         (!c.productIds.length || c.productIds.includes(p.id)) &&
         (!c.categoryIds.length || c.categoryIds.includes(p.category_id)),
     );
     const scope = [
       ...products
         .filter((p) => c.productIds.includes(p.id))
         .map((p) => p.name),
       ...menu.categories
         .filter((k) => c.categoryIds.includes(k.id))
         .map((k) => k.name),
     ].join(" · ");
     return `<article class="campaign-card" data-expires="${esc(c.expires_at || "")}">${photo({ image: c.banner || food?.image, name: c.title }, "campaign-photo")}<div><strong>${c.type === "percent" ? c.value + "%" : c.type === "fixed" ? money(c.value) : "Yetkazish bepul"}</strong><h2>${esc(c.title || c.code)}</h2><p>${esc(c.description)}</p><small>${esc(scope)} ${c.min_subtotal ? " · Kamida " + money(c.min_subtotal) : ""} ${c.max_discount ? " · Ko‘pi bilan " + money(c.max_discount) : ""} ${c.per_customer_limit ? " · Bir mijozga " + c.per_customer_limit + " marta" : ""}</small></div><div class="campaign-code"><b>${esc(c.code)}</b>${btn("copy-promo:" + c.code, icon("copy", 16) + " Nusxalash")}<span class="campaign-countdown"></span></div>${btn("use-promo:" + c.code, "Promokodni ishlatish", "gold campaign-use")}</article>`;
   })
   .join("")}</div></section>`;
}
let quoteRequest = 0,
  quoteTimer;
function cartQuote(code) {
  return api("promo/quote", {
    mode: draft.mode,
    phone: draft.phone,
    code,
    items: lines().map(({ id, sizeId, qty, price }) => ({
      id,
      sizeId,
      qty,
      price,
    })),
  });
}
function offerSummary(o, i) {
  if (o.missing) return "Yana " + money(o.missing) + " qo‘shing";
  if (o.message) return esc(o.message);
  if (needsRoute()) return "Yakuniy summa manzil tasdiqlangach hisoblanadi";
  return (!i ? "Eng foydali promokod · " : "") + money(o.savings);
}
function recommendOffers() {
  clearTimeout(quoteTimer);
  const seq = ++quoteRequest,
    root = $("#promo-options");
  if (!root || !activeOffers().length || lines().some((x) => x.invalid)) return;
  root.textContent = "Aksiyalar tekshirilmoqda…";
  quoteTimer = setTimeout(async () => {
    try {
      const { options } = await cartQuote("");
      if (!root.isConnected || seq !== quoteRequest) return;
      root.innerHTML = options
        .map(
          (o, i) =>
            `<div class="between"><span><b>${esc(o.code)}</b><small>${esc(o.promo?.label || "")} · ${money(o.promo?.min_subtotal || activeOffers().find((p) => p.code === o.code)?.min_subtotal || 0)} dan · ${o.promo?.expires_at ? localStamp(o.promo.expires_at) + " gacha" : "Muddat belgilanmagan"}</small><small>${offerSummary(o, i)}</small></span>${!o.message && promo?.code !== o.code ? btn("use-promo:" + o.code, "Qo‘llash", "light") : ""}</div>`,
        )
        .join("");
    } catch (e) {
      root.textContent = "Aksiyalarni tekshirib bo‘lmadi";
    }
  }, 130);
}
async function applyOffer(code) {
  const fingerprint = JSON.stringify([cart, draft.phone, draft.mode]);
  const request = ++quoteRequest;
  const { selected } = await cartQuote(code);
  if (request !== quoteRequest) return;
  if (
    fingerprint !== JSON.stringify([cart, draft.phone, draft.mode]) ||
    view !== "cart" ||
    step !== 1
  )
    return;
  if (selected.message)
    return toast(
      selected.message +
        (selected.missing ? " Yana " + money(selected.missing) : ""),
    );
  promo = selected.promo;
  draft.code = promo.code;
  drawCart();
  toast(
    needsRoute()
      ? "Promokod qo‘llandi. Yakuniy summa manzil tasdiqlangach hisoblanadi."
      : "Promokod muvaffaqiyatli qo‘llanildi! Siz " +
          money(selected.savings) +
          " tejadingiz!",
  );
}
function startCampaignTimers() {
  clearInterval(promoCampaignTimer);
  const tick = () => {
    promoSpotlight();
    if (!activeOffers().some((c) => c.expires_at))
      clearInterval(promoCampaignTimer);
    $$(".campaign-card").forEach((card) => {
      const end = Date.parse(card.dataset.expires);
      const out = $(".campaign-countdown", card);
      if (!out || !end) return;
      const left = Math.max(0, end - serverNow());
      if (!left) {
        const rail = card.parentElement;
        card.remove();
        if (!rail.childElementCount) {
          rail.closest(".offers-zone")?.remove();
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
  };
  tick();
  if (activeOffers().some((c) => c.expires_at))
    promoCampaignTimer = setInterval(tick, 1000);
}
function sizes(p) {
  if (!p.sizes.length) return "";
  if (p.sizes.length === 1)
    return `${p.original > price(p) ? "<del>" + money(p.original) + "</del>" : ""}<strong class="single-price">${money(price(p))}</strong>`;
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
  return `<article class="card" data-product="${p.id}">${fav(p)}${p.discount_percent ? `<span class="sale">−${p.discount_percent}%</span>` : ""}${btn("product:" + p.id, photo(p) + `<h3>${esc(p.name)}</h3>`, "cover")}<p>${esc(text(p))}</p>${segments(p)}${p.original && size(p) && p.original > price(p) ? `<del>${money(p.original)}</del>` : ""}<div class="buy-row"><strong class="selected-price" aria-live="polite">${size(p) ? money(price(p)) : ""}</strong><div class="buy">${buyAction(p)}</div></div></article>`;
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
  promoSpotlight();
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
    `${!query && !onlyFav && !cat ? campaignMarkup() : ""}<h2 class="heading">${esc(title)} <small>${list.length} ta</small>${query || onlyFav ? btn("home", "Tozalash", "plain red") : ""}</h2><div class="grid">${list.map(card).join("")}</div>${!list.length ? empty("Taom topilmadi") : ""}${!cat && !query && !onlyFav ? recommendationsBanner() + captainSection() + (popular.length ? `<h2 class="heading">${icon("flame")} Ko‘p buyurtma qilingan</h2><div class="rail picks">${popular.map(featured).join("")}</div>` : "") : ""}`;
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
  if (!target) return;
  footerObserver?.disconnect();
  footerObserver = new IntersectionObserver(
    async (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      footerObserver.disconnect();
      try {
        await loadResource("/maps.js");
      } catch {
        return;
      }
      if (!target.isConnected) return;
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
  invalidateRoute();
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
  const fee = needsRoute()
    ? (currentQuote()?.fee ?? 0)
    : draft.mode === "pickup" ||
        active?.type === "free_delivery" ||
        (r.free && sub - discount >= r.free)
      ? 0
      : r.fee;
  const allowed = wallet?.enabled
    ? Math.min(
        wallet.balance,
        Math.floor(((sub - discount) * wallet.cap) / 100),
      )
    : 0;
  const bonus = useBonus ? allowed : 0;
  return {
    sub,
    discount,
    fee,
    allowed,
    bonus,
    total: sub + fee - discount - bonus,
    active,
    items,
  };
}
function field(key, label, max, attrs = "") {
  return `<label>${label}<input name="${key}" value="${esc(draft[key])}" maxlength="${max}" ${attrs}></label>`;
}
function locationFields() {
  const pickup = draft.mode === "pickup";
  return `<div class="sizes">${btn("mode:delivery", icon("bike", 18) + "Yetkazish", pickup ? "" : "active", "", "" + (r.delivery ? "" : "disabled"))}${btn("mode:pickup", icon("store", 18) + "Olib ketish", pickup ? "active" : "", "", r.pickup ? "" : "disabled")}</div>
 ${
   pickup
     ? `<div class="location-summary">${icon("store", 18)}<span><b>${esc(r.name)}</b><small>${esc(r.address)} · ${r.minutes ? r.minutes + " daqiqa" : "Tayyorlash vaqti tasdiqlanadi"}</small></span></div>`
     : `${btn("map-location", icon("map-pin", 19) + "<span>" + esc(draft.address || "Manzilni tanlash") + "</span>" + icon("chevron-right", 17), "route")}${savedAddresses()}`
 }
 <details class="recipient" ${!hasPhone(draft.phone) || $("#checkout .recipient")?.open ? "open" : ""}>
 <summary>${icon("user-round", 19)}<span>${esc(draft.name || "Qabul qiluvchi")}<small>${hasPhone(draft.phone) ? esc(draft.phone) : "Telefon raqamini kiriting"}</small></span>${icon("pen-line", 17)}</summary>
 <div class="stack">${field("name", "Ism va familiya", 70, 'autocomplete="name"')}${field("phone", "Telefon raqami", 24, 'type="tel" inputmode="numeric" autocomplete="tel"')}
 ${customerSession ? "" : `<label class="remember"><input type="checkbox" name="remember" ${draft.remember ? "checked" : ""}> Keyingi buyurtmalar uchun saqlash</label>`}
 </div></details>`;
}
function sides() {
  const list = products.filter(
    (p) =>
      p.is_available &&
      !p.sample &&
      p.image &&
      size(p) &&
      price(p) > 0 &&
      !cart.some((x) => x.id === p.id) &&
      /ichimlik|sous|fri|shirin|desert|gazak|qo.shimcha|nugget|suv|salat|sharbat/i.test(
        p.category + " " + p.name,
      ),
  );
  return list.length
    ? `<section class="sides"><h3>Yana nimadir qo‘shamizmi?</h3><div>${list
        .slice(0, 10)
        .map((p) =>
          btn(
            "add:" + p.id,
            photo(p) +
              "<b>" +
              esc(p.name) +
              "</b><small>" +
              money(price(p)) +
              "</small>" +
              icon("plus", 18),
            "plain",
            p.name + " qo‘shish",
          ),
        )
        .join("")}</div></section>`
    : "";
}
let editing, editorFrom, editingAddressId;
let disposeEditor;
function clearMaps() {
  disposeEditor?.();
  disposeEditor = null;

  locationMap?.destroy();
  locationMap = null;
}
let locationMap;
let locationReturnToCart = false;
let orderFromMap;
const resources = new Map();
function loadResource(src) {
  if (!resources.has(src))
    resources.set(
      src,
      new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = src;
        script.onload = resolve;
        script.onerror = () => {
          resources.delete(src);
          reject(Error("Resource unavailable"));
        };
        document.head.append(script);
      }),
    );
  return resources.get(src);
}
function prepareAddress() {
  return Promise.all([loadResource("/maps.js"), loadResource("/address.js")]);
}
async function openLocationEditor(submit = false, saved = null) {
  const from = view;
  editingAddressId = saved?.id;
  const previous = addressData();
  const mode = draft.mode;
  if (saved) useAddress(saved);
  try {
    await prepareAddress();
    if (from === view && dialog.open) window.showAddressEditor(submit);
  } catch {
    if (from !== view) return;
    editorFrom = from;
    locationReturnToCart = from === "cart";
    orderFromMap = false;
    view = "location";
    editing = addressData();
    sheet(
      `<div class="stack"><h2>Yetkazish manzili</h2><p>Xarita yuklanmadi. Manzilni yozing.</p>${field("address", "Ko‘cha va uy", 250)}${field("landmark", "Mo‘ljal", 160)}${field("apartment", "Xonadon", 40)}<input type="checkbox" name="save_address" hidden>${btn("confirm-location", "Tasdiqlash", "sun")}${btn("location-back", "Orqaga")}</div>`,
    );
    dialog.dataset.quote = String(totals().total);
    editing.lat = editing.lng = null;
  } finally {
    if (saved) {
      useAddress(previous);
      draft.mode = mode;
      if (view === "location") {
        const consent = $("[name=save_address]", dialog),
          label = $("[name=label]", dialog);
        if (consent) consent.checked = true;
        if (label)
          label.value =
            saved.label ||
            read("address-label-" + customerSession?.id + "-" + saved.id, "Uy");
        if ($(".landmark")) $(".landmark").open = true;
      }
    }
  }
}

let step = 1;
const checkoutSteps = ["Savat", "Yetkazish", "Tasdiqlash", "Kuzatish"];
function stepsBar(n) {
  return `<ol class="checkout-steps" aria-label="Buyurtma bosqichlari">${checkoutSteps.map((t, i) => `<li ${n === i + 1 ? 'aria-current="step"' : ""} class="${i < n ? "lit" : ""}"><b>${i + 1}</b>${t}</li>`).join("")}</ol>`;
}
function routePage(path, replace = false) {
  if (location.hash !== "#" + path)
    history[replace ? "replaceState" : "pushState"](
      { qp: path },
      "",
      "#" + path,
    );
}
function leavePage() {
  if (/^#(checkout|track)\//.test(location.hash))
    history.replaceState(null, "", location.pathname + location.search);
}
const currentActiveOrder = () =>
  orders.find(
    (o) => !["done", "cancelled", "rejected", "refunded"].includes(o.status),
  );
let quoteExpiry;
function drawCart() {
  view = "cart";
  clearTimeout(quoteExpiry);
  if (step === 3 && needsRoute()) {
    const q = currentQuote();
    if (!q) step = 2;
    else
      quoteExpiry = setTimeout(
        () => {
          if (view === "cart" && step === 3 && !busy) {
            invalidateRoute();
            step = 2;
            drawCart();
            toast("Hisoblash muddati tugadi. Narxni tekshiring.");
          }
        },
        Math.max(0, q.expires - serverNow()),
      );
  }
  if (!cart.length) step = 1;
  routePage("checkout/" + step);
  if (cart.length && draft.mode === "delivery")
    prepareAddress()
      .then(() => QaroqchiMaps.prepare())
      .catch(() => {});
  const { items, sub, discount, fee, total, active, bonus, allowed } = totals();
  const waiting = needsRoute() && !currentQuote(),
    remaining =
      active?.type === "free_delivery"
        ? 0
        : Math.max(0, r.free - sub + discount);
  const activeOrder = identityReady ? currentActiveOrder() : null;
  const activeNotice = activeOrder
    ? `<section class="active-checkout-notice stack" role="status"><b>Faol buyurtmangiz bor · #${esc(activeOrder.order_number)}</b><small>Yangi buyurtma berish uchun avvalgi buyurtma yakunlanishini kuting. Savatingiz saqlanadi.</small>${btn("ticket:" + activeOrder.id, "Buyurtmani kuzatish", "light full")}</section>`
    : "";
  const minimum = sub < r.minimum ? "Minimal buyurtma " + money(r.minimum) : "";
  const blocked =
    r.reason || minimum || !r[draft.mode] || items.some((x) => x.invalid);
  const labels = ["", "Savat", "Qabul qilish", "Buyurtmani tekshiring"];
  const page =
    step === 1
      ? `${items.map(({ p, s, qty, price, invalid }, i) => `<div class="line row">${p ? photo(p) : ""}<div class="grow stack"><div class="between"><b>${esc(p?.name || "Mavjud emas")}</b>${btn("remove:" + i, icon("trash-2", 18), "plain red", "Olib tashlash")}</div>${p?.components ? `<small>${esc(p.components)}</small>` : ""}${invalid ? '<span class="red">Mavjud emas</span>' : `<small>1 dona · ${money(price)}</small>`}${p && (p.sizes.length > 1 || (!s && p.sizes.length)) ? `<select aria-label="O‘lcham" data-item="${i}">${!s ? "<option disabled selected>O‘lchamni tanlang</option>" : ""}${p.sizes.map((z) => `<option value="${z.id}" ${z === s ? "selected" : ""}>${esc(z.label)}</option>`).join("")}</select>` : esc(s?.label)}<div class="between">${counter(qty, i)}<b>${s ? money(price * qty) : "—"}</b></div></div></div>`).join("")}<section class="extras promo-entry stack"><b>${icon("tag", 17)} Promokod</b><div id="promo-options" class="stack"></div><div class="row promo-controls"><input name="code" maxlength="24" aria-label="Promokod" placeholder="Kodni kiriting" value="${esc(draft.code)}">${btn("promo", "Qo‘llash", "light")}</div>${promo ? btn("remove-promo", esc(promo.code) + " · Bekor qilish", "plain red full") : ""}</section>${sides()}`
      : step === 2
        ? `${locationFields()}${field("comment", "Yetkazish bo‘yicha izoh (ixtiyoriy)", 500)}`
        : `<section class="review-contact"><b>${esc(draft.name || "Mehmon")} · ${esc(draft.phone)}</b><p>${esc(draft.mode === "pickup" ? r.address : [draft.address, draft.entrance, draft.apartment, draft.landmark].filter(Boolean).join(" · "))}</p>${esc(draft.comment)} ${btn("step-back", "Tahrirlash", "plain red")}</section>
 ${items.map(({ p, s, qty, price }) => `<div class="row review-line">${p ? photo(p) : ""}<div class="grow">${qty} × ${esc(p?.name)}<small>${esc(s?.label)}</small></div><b>${money(qty * price)}</b></div>`).join("")}
 <div class="row">${icon("banknote")} Faqat naqd to‘lov</div>`;
  sheet(
    `<div class="order-wrap"><div class="cart-title">${btn(step === 1 ? "close" : "step-back", icon("chevron-left"), "round page-back", "Orqaga")}<h2>${labels[step]}</h2>${step === 1 && cart.length ? btn("clear", icon("trash-2", 18) + " Tozalash", "plain red", "Savatni bo‘shatish") : ""}</div>
 ${stepsBar(step)}
 ${activeNotice}
 ${!cart.length ? empty("Savat bo‘sh") : `<form id="checkout" class="stack" novalidate>${page}<section class="stack bill">${step === 1 && allowed ? btn("bonus", (useBonus ? "Bonusni olib tashlash" : "Bonus ishlatish") + " · " + money(allowed), "light") : ""}${bonus ? `<div class="between">Bonus<b>−${money(bonus)}</b></div>` : ""}${active ? `<b>${esc(active.code)} · ${waiting ? "Promokod qo‘llandi" : "Siz " + money(Math.max(0, discount + (draft.mode === "delivery" && !(r.free && sub >= r.free) ? (currentQuote()?.base ?? r.fee) : 0) - fee)) + " tejadingiz"}</b>` : ""}${promo && !active ? `<small class="warn">${sub < promo.min_subtotal ? "Minimal summa " + money(promo.min_subtotal) : "Tanlangan taomlar uchun kod amal qilmaydi"}</small>` : ""}<div class="between">Taomlar<b>${money(sub)}</b></div>${discount ? '<div class="between">Chegirma<b>−' + money(discount) + "</b></div>" : ""}<div class="between">${draft.mode === "pickup" ? "Olib ketish" : "Yetkazish"}<b>${waiting ? "Manzil tasdiqlangach hisoblanadi" : deliveryPrice(fee)}</b></div>${currentQuote() ? "<div class='between'>Restorandan manzilgacha <b>" + km(currentQuote().meters) + "</b></div>" : ""}${draft.mode === "delivery" && remaining && (fee || (waiting && (r.fee || r.perKm || r.tiers.length))) ? "<small>Bepul yetkazib berish uchun yana " + money(remaining) + "lik mahsulot qo‘shing.</small>" : ""}${needsRoute() && routeError ? "<p class='red' role='alert'>" + esc(routeError) + "</p>" : ""}${!waiting && draft.mode === "delivery" && !fee ? "<small>Beruniy hududida yetkazib berish bepul</small>" : ""}</section><div class="sticky">${blocked ? '<small class="red">' + esc(reasonText(r) || minimum || "Tanlovni tekshiring") + "</small>" : ""}<button class="primary full sun" ${blocked || busy || (step === 3 && activeOrder) ? "disabled" : ""}>${busy ? "Yuborilmoqda…" : step === 3 ? "Buyurtmani tasdiqlash" : routeError && needsRoute() ? "Qayta urinish" : "Davom etish"} · ${waiting ? "Taomlar " + money(total) : money(total)} ${icon("arrow-right", 17)}</button></div></form>`}</div>`,
    "order-page cart-sheet step-" + step,
  );
  recommendOffers();
}
function previousStep() {
  if (view === "location") return $('[data-act="location-back"]')?.click();
  if (step > 1) {
    step--;
    routePage("checkout/" + step, true);
    drawCart();
  } else closeSheet();
}
function restorePage() {
  const match = location.hash.match(/^#(checkout|track)\/(\d+)$/);
  if (!menu || busy) return;
  if (!match) {
    if (
      dialog.classList.contains("order-page") ||
      (view === "location" && locationReturnToCart)
    )
      closeSheet();
    return;
  }
  clearMaps();
  if (match[1] === "track") {
    if (orders.some((o) => o.id === +match[2])) track(+match[2]);
    else leavePage();
  } else if (cart.length) {
    step = Math.min(3, Math.max(1, +match[2]));
    if (
      step === 3 &&
      (!hasPhone(draft.phone) || (draft.mode === "delivery" && !draft.address))
    )
      step = 2;
    routePage("checkout/" + step, true);
    drawCart();
  } else {
    leavePage();
    closeSheet();
  }
}
window.addEventListener("popstate", restorePage);
document.addEventListener("keydown", (e) => {
  if (
    e.key === "Escape" &&
    dialog.open &&
    dialog.classList.contains("order-page") &&
    !$("dialog.qp-ask[open]")
  ) {
    e.preventDefault();
    window.qpBack();
  }
});
const finished = (o) =>
  ["done", "cancelled", "rejected", "refunded"].includes(o.status);
function progress(o) {
  const pickup = o.mode === "pickup";
  const stages = [
    o.status === "new" ? "Qabul qilinmoqda" : "Buyurtma qabul qilindi",
    "Tayyorlanmoqda",
    pickup ? "Olib ketishga tayyor" : "Yetkazib berilmoqda",
    pickup ? "Olib ketildi" : "Yetkazildi",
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
  return `${deadline(o)}<ol class="journey" aria-label="Buyurtma holati">${stages
    .map((label, i) => {
      const complete = i < index || o.status === "done",
        current = i === index && !complete;
      return `<li class="${complete ? "complete" : current ? "current" : ""}" ${current ? 'aria-current="step"' : ""}><i>${complete ? icon("check", 13) : i + 1}</i>${label} <small>${o.timeline?.[["accepted", "preparing", pickup ? "ready" : "delivering", "done"][i]] ? localStamp(o.timeline[["accepted", "preparing", pickup ? "ready" : "delivering", "done"][i]]).slice(-5) : ""}</small></li>`;
    })
    .join("")}</ol>`;
}
function ticket(o, details = false) {
  const address = [o.address, o.entrance, o.apartment, o.landmark]
    .filter(Boolean)
    .join(" · ");
  return `<section class="ticket stack"><div class="between"><b>#${esc(o.order_number)}</b>${statusTag(o)}</div><small>${dateTime(o.created_at)} · ${o.mode === "delivery" ? "Yetkazish" : "Olib ketish"}${finished(o) || o.prep_minutes || ["ready", "delivering"].includes(o.status) ? "" : " · Tayyorlash vaqti tasdiqlanadi"}</small>
 ${details ? "" : `<div class="between"><span>${esc(o.items.map((item) => item.qty + " × " + item.product_name).join(", "))}</span><strong>${money(o.total)}</strong></div>`}
 ${!finished(o) || details || o.status !== "done" ? progress(o) : ""}
 ${details ? `<p>${esc(o.customer_name)} · ${esc(o.phone)}</p>${address ? `<p>${esc(address)}</p>` : ""}${o.distance_meters ? `<small>Restorandan manzilgacha · ${km(o.distance_meters)}</small>` : ""}${o.lat != null ? `<small>${o.lat}, ${o.lng}</small>` : ""}${o.comment ? `<p>${esc(o.comment)}</p>` : ""}${summary(o)}` : btn("ticket:" + o.id, "Buyurtma tafsilotlari " + icon("chevron-right", 16), "plain red")}
 ${o.status === "done" ? (o.review ? `<p>Bahoyingiz: ${o.review.rating}/5 · ${esc(o.review.comment)}</p>` : btn("review:" + o.id, icon("star", 18) + "Baholash", "light")) : ""}
 ${finished(o) ? btn("reorder:" + o.id, "Qayta buyurtma berish", "sun full") : ""}${o.status === "new" ? btn("cancel:" + o.id, "Bekor qilish", "light") : ""}</section>`;
}
let ticketId;
function track(id) {
  const order = orders.find((o) => o.id === id);
  if (order) {
    view = "ticket";
    routePage("track/" + id, true);
    if (!finished(order)) save("tracking", id);
    else if (read("tracking", null) === id) save("tracking", null);
    ticketId = id;
    sheet(
      `<div class="order-wrap"><div class="cart-title">${btn("close", icon("chevron-left"), "round page-back", "Menyuga")}<h2>Buyurtma tafsilotlari</h2></div>${order.status === "cancelled" ? "" : stepsBar(4)}<div class="status-art ${esc(order.status)}" aria-live="polite">${icon({ done: "circle-check", cancelled: "circle-x", delivering: "bike", preparing: "pizza" }[order.status] || "chef-hat", 46)}<b>${esc(statusText(order))}</b></div>${ticket(order, true)}<div class="sticky">${btn("history", "Buyurtmalarim", "light full")}</div></div>`,
      "order-page details-sheet",
    );
    return;
  }
  leavePage();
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
  let digits = value.replace(/\D/g, "");
  if (value.startsWith("+998") || digits.length > 9)
    digits = digits.replace(/^998/, "");
  if (digits.length === 12 && digits.startsWith("998"))
    digits = digits.slice(3);
  if (digits.length > 9) return "+998 " + digits;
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
  if (["phone", "customer_phone"].includes(e.target.name)) {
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
    if ($("#phone-error")) $("#phone-error").textContent = "";
  }
  const name = e.target.name;
  if (name && e.target.form?.id === "checkout") {
    if (name === "remember") {
      draft.remember = e.target.checked;
      return;
    }
    draft[name] = e.target.value;
    if (name === "phone" || name === "name") {
      if (routePending) $("#checkout .sticky button").disabled = false;
      invalidateRoute();
      const summary = $(".recipient summary span");
      summary.innerHTML =
        esc(draft.name || "Qabul qiluvchi") +
        "<small>" +
        esc(draft.phone) +
        "</small>";
    }
    updateBadge();
  }
});
dialog.addEventListener("close", () => {
  if (dialog.open) return;
  if (dialog.dataset.locked === "true") {
    welcome();
    return;
  }
  if (view === "ticket") save("tracking", null);
  leavePage();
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
async function completeOrder(id, attempt, receipt) {
  if (read("attempt", {})?.key === attempt.key) save("attempt", null);
  if (attempt.lines === JSON.stringify(cart)) {
    if (!customerSession && draft.remember) saveRecipient();
    else if (!hasPhone(defaultRecipient.phone))
      defaultRecipient = { name: draft.name, phone: draft.phone };
    Object.assign(draft, defaultRecipient, {
      remember: false,
      comment: "",
      code: "",
    });
    cart = [];
    useBonus = false;
    promo = null;
    save("cart", []);
    updateBadge();
    for (const p of products) if (p) syncProduct(p);
  }
  if (receipt && !orders.some((o) => o.id === id)) orders.unshift(receipt);
  save("orders-cache", { owner: customerSession?.id ?? "guest", orders });
  updateBadge();
  if (orders.some((o) => o.id === id)) {
    track(id);
    void refresh("orders");
  } else {
    closeSheet();
    toast("Buyurtma qabul qilindi");
    await refresh("orders");
    track(id);
  }
}
async function recover(attempt) {
  if (!attempt?.key) return false;
  const { id } = await api("orders/receipt", { key: attempt.key });
  if (!id) return false;
  await completeOrder(id, attempt);
  return true;
}
dialog.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  if (f.id === "welcome") return finishWelcome(f);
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
      if (f.id === "preferences") {
        await accountChange({
          action: "preferences",
          orders: f.orders.checked,
          promos: f.promos.checked,
        });
        render();
        toast("Sozlamalar saqlandi");
      }
      if (f.id === "customer-profile") {
        await accountChange({
          name: f.profile_name.value,
          ...(oldServer || customerSession.verified
            ? {}
            : { phone: f.profile_phone.value }),
        });
        draft.phone = defaultRecipient.phone = formatPhone(
          customerSession.phone,
        );
        invalidateRoute();
        draft.name = defaultRecipient.name = customerSession.name;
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
  if (step === 1) {
    if (promo && !totals().active)
      return toast("Promokod shartlarini tekshiring yoki kodni olib tashlang");
    step = 2;
    return drawCart();
  }
  if (!navigator.onLine)
    return toast("Internet aloqasini tekshiring. Savat saqlandi.");
  if (!freshMenu || !identityReady) {
    toast("Menyu va ma’lumotlar tekshirilmoqda. Qayta urinib ko‘ring.");
    return;
  }
  if (!hasPhone(draft.phone)) {
    if (step === 3) {
      step = 2;
      return drawCart();
    }
    $(".recipient").open = true;
    f.phone.focus();
    return toast("Telefon raqamini kiriting. Masalan, 90 123 45 67");
  }
  if (
    draft.mode === "delivery" &&
    (!draft.address || (needsRoute() && draft.lat == null))
  )
    return openLocationEditor(true);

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
  if (needsRoute() && step === 3 && !currentQuote()) {
    invalidateRoute();
    step = 2;
    drawCart();
    return toast("Narxni qayta tekshiring.");
  }
  if (step === 2) {
    if (needsRoute() && currentQuote()) {
      step = 3;
      return drawCart();
    }
    if (needsRoute()) return reviewDelivery(f, items, active);
    if (promo) {
      const selectedCode = promo.code;
      let quote;
      try {
        quote = await cartQuote(selectedCode);
      } catch (err) {
        failure(err);
        return;
      }
      if (
        !f.isConnected ||
        view !== "cart" ||
        step !== 2 ||
        promo?.code !== selectedCode
      )
        return;
      if (
        quote.selected.message ||
        quote.selected.total !== total + totals().bonus
      ) {
        promo = null;
        draft.code = "";
        step = 1;
        drawCart();
        return toast(
          quote.selected.message || "Summa yangilandi. Savatni tekshiring.",
        );
      }
    }
    step = 3;
    return drawCart();
  }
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
    bonus: totals().bonus,
    promo: active?.code,
  };
  if (needsRoute()) payload.deliveryQuote = currentQuote();
  delete payload.code;
  delete payload.remember;
  if (payload.mode === "pickup") for (const k of addressKeys) delete payload[k];
  const fingerprint = JSON.stringify(payload);
  busy = true;
  const submit = $("#checkout button:not([type])");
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
    const last = read("attempt", {});
    if (last.key && (await recover(last))) return;
    const key = last.digest === digest ? last.key : crypto.randomUUID();
    const attempt = { key, digest, lines: JSON.stringify(cart) };
    save("attempt", attempt);
    let result;
    try {
      result = await api("orders", { ...payload, key });
    } catch (err) {
      if (
        (!err.status || err.status >= 500 || err.status < 400) &&
        (await recover(attempt))
      )
        return;
      if (err.status >= 400 && err.status < 500) save("attempt", null);
      throw err;
    }
    await completeOrder(result.id, attempt, result.receipt);
  } catch (err) {
    failure(err);
    f.inert = false;
    submit.textContent = label;
    submit.disabled = false;
    if (err.code === "ACTIVE_ORDER") {
      await refresh("orders");
    } else if (err.status === 409) {
      if (needsRoute()) {
        invalidateRoute();
        step = 2;
      }
      if (useBonus) {
        useBonus = false;
        step = 1;
        void loadWallet().catch(failure);
      }
      await refresh("menu");
    }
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
  if (busy && ["add", "confirm", "qty", "remove", "clear", "size"].includes(a))
    return;
  if (a === "retry") return location.reload();
  if (a === "restore-profile") {
    const recovery = $("#welcome [name=recovery]").value.trim();
    if (!recovery) return toast("Kalitni kiriting");
    await api("customer/register", { recovery });
    save("identity-change", Date.now());
    return location.reload();
  }
  if (a === "recovery-key") {
    const { value } = await api("customer/recovery", {});
    $("#recovery-key").textContent = value;
    return;
  }
  if (a === "check-version") {
    if (navigator.userAgent.includes("QaroqchiPizza/")) {
      location.href = "/app/check-update";
      return;
    }
    const { release } = await api("app/update");
    $("#update-status").textContent = release
      ? "Faol versiya · " + release.title
      : "Hozircha yangi versiya e’lon qilinmagan";
    return;
  }
  if (a === "browse") return finishWelcome();
  if (a === "contact") return welcome(false);
  if (
    a === "erase-local" &&
    (await ask(
      "Ism, telefon va saqlangan manzillar o‘chirilsinmi?",
      "O‘chirish",
    ))
  ) {
    for (const k of ["guest-contact", "saved-address", "address-book"])
      save(k, null);
    guestBook = [];
    savedContact = null;
    defaultRecipient = { name: "", phone: "+998 " };
    useAddress(null);
    Object.assign(draft, defaultRecipient, { remember: false, comment: "" });
    closeSheet();
    if (oldServer) {
      try {
        sessionStorage.removeItem("qp-30-contact");
      } catch {}
      location.reload();
      return;
    }
    toast("Ma’lumotlar o‘chirildi");
    return;
  }
  if (a === "step-back") return previousStep();
  if (a === "cart") {
    step = 1;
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
  if (a === "dismiss-promo") {
    save("seen-" + x, true);
    render();
    return;
  }
  if (a === "show-promos") {
    closeSheet();
    cat = 0;
    onlyFav = false;
    query = "";
    $("#search").value = "";
    render();
    $(".offers-zone")?.scrollIntoView({
      block: "start",
      behavior: motion.matches ? "instant" : "smooth",
    });
    return;
  }
  if (a === "slide-promo") {
    const rail = $(".campaigns");
    rail.scrollTo({
      left:
        rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 10
          ? 0
          : rail.scrollLeft + rail.clientWidth,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
    return;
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
    if (cart.length) {
      step = 1;
      drawCart();
      return applyOffer(x);
    } else {
      draft.code = x;
      promo = activeOffers().find((c) => c.code === x);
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
    if (
      a === "clear" &&
      !(await ask("Savatdagi barcha taomlar olib tashlansinmi?", "Tozalash"))
    )
      return;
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
  if (a === "bonus") {
    useBonus = !useBonus;
    return drawCart();
  }
  if (a === "reorder") {
    const order = orders.find((o) => o.id === +x);
    if (!order) return;
    if (
      cart.length &&
      !(await ask(
        "Savat avvalgi buyurtma bilan almashtirilsinmi?",
        "Almashtirish",
      ))
    )
      return;
    await refresh("menu");
    const warnings = [],
      next = [];
    for (const item of order.items) {
      const p = by(item.product_id),
        s = p?.sizes.find((s) =>
          item.variant ? s.id === item.variant : s.label === item.size_label,
        );
      if (!p?.is_available || !s || !price(p, s)) {
        warnings.push(item.product_name + " mavjud emas");
        continue;
      }
      if (
        price(p, s) !== item.unit_price ||
        p.name !== item.product_name ||
        s.label !== item.size_label ||
        (item.components || "") !== (p.components || "")
      )
        warnings.push(p.name + " o‘zgardi");
      next.push({ id: p.id, sizeId: s.id, qty: item.qty });
    }
    if (next.length) {
      cart = next;
      promo = null;
      draft.code = "";
      useBonus = false;
      step = 1;
      syncCart();
      drawCart();
    }
    toast(warnings.join(" · ") || "Joriy narxlar bilan savatni tekshiring");
    return;
  }
  if (a === "ticket") track(+x);
  if (a === "history") track();
  if (a === "review") rateOrder(+x);
  if (a === "profile")
    customerSession
      ? profile()
      : oldServer
        ? welcome(false)
        : registrationRequired
          ? welcome()
          : openCustomerAuth();
  if (a === "change-phone") openCustomerAuth(true);
  if (a === "customer-resend") {
    loginName = $("[name=customer_name]", dialog).value;
    await requestOtp(b);
  }
  if (a === "customer-logout") {
    if (
      registrationRequired &&
      !(await ask(
        "Qayta kirish uchun tiklash kaliti kerak. Uni saqlab oldingizmi?",
        "Chiqish",
      ))
    )
      return;
    await api("customer/logout", {});
    if (registrationRequired) {
      stopEvents?.();
      identityReady = false;
      orderGeneration++;
      for (const k of [
        "guest-contact",
        "address-book",
        "saved-address",
        "orders-cache",
        "tracking",
        "attempt",
        "fav",
        "cart",
        "menu-v30",
      ])
        save(k, null);
      save("identity-change", Date.now());
      history.replaceState(null, "", "/");
      location.reload();
      return;
    }
    await reloadIdentity();
    toast("Profilingizdan chiqdingiz");
  }
  if (a === "location" && view === "profile")
    return openLocationEditor(false, {});
  if (a === "location" || a === "map-location" || a === "gps")
    openLocationEditor();
  if (a === "edit-address")
    return openLocationEditor(
      false,
      (customerSession?.addresses || guestBook).find((v) => v.id === +x),
    );
  if (a === "address") {
    const address = (customerSession?.addresses || guestBook).find(
      (v) => v.id === +x,
    );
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
    if (customerSession) {
      await accountChange({ action: "remove-address", id: +x });
      save("address-label-" + customerSession.id + "-" + x, null);
    } else {
      guestBook = guestBook.filter((a) => a.id !== +x);
      save("address-book", guestBook);
      save("saved-address", guestBook[0] || null);
    }
    if (
      !(customerSession?.addresses || guestBook).some(
        (a) => a.address === draft.address,
      )
    )
      useAddress(null);
    if (view === "cart") return drawCart();
    b.closest(".row").remove();
    if (!(customerSession?.addresses || guestBook).length)
      $(".saved-list", dialog)?.remove();
  }
  if (a === "confirm-location") {
    if (b.disabled) return;
    const before = Number(dialog.dataset.quote);
    for (const key of ["address", "apartment", "landmark", "entrance"])
      editing[key] = $("[name=" + key + "]", dialog)?.value.trim() || "";
    editing.label = $("[name=label]", dialog)?.value || "Uy";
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
    if (needsRoute() && locationReturnToCart && editing.lat == null)
      return toast(
        "Yo‘l masofasi uchun xaritada uyingizni belgilang yoki GPS tugmasini bosing.",
      );
    if (editing.address.length < 4 || /^https?:/i.test(editing.address)) {
      $("[name=address]", dialog).focus();
      return toast("To‘liq manzilni kiriting");
    }
    if ($("[name=save_address]", dialog).checked) {
      b.disabled = true;
      try {
        if (customerSession) {
          await accountChange({
            ...editing,
            id: editingAddressId,
            action: "address",
            consent: true,
          });
          const saved = customerSession.addresses.find(
            (item) =>
              item.address === editing.address &&
              item.apartment === editing.apartment,
          );
          if (saved)
            save(
              "address-label-" + customerSession.id + "-" + saved.id,
              $("[name=label]", dialog)?.value || "Uy",
            );
        } else {
          const item = {
            ...editing,
            id: editingAddressId || Date.now(),
            label: $("[name=label]", dialog)?.value || "Uy",
          };
          guestBook = [
            item,
            ...guestBook.filter(
              (a) =>
                a.id !== item.id &&
                (a.address !== item.address || a.apartment !== item.apartment),
            ),
          ];
          save("address-book", guestBook);
          save("saved-address", item);
        }
      } finally {
        b.disabled = false;
      }
    }
    if (!b.isConnected) return;
    useAddress(editing);
    clearMaps();
    updateBadge();
    if (locationReturnToCart) {
      drawCart();
      if (before !== totals().total)
        return toast("Summa yangilandi. Savatni tekshiring.");
      if (orderFromMap && $("#checkout")) return $("#checkout").requestSubmit();
    } else if (editorFrom === "profile") profile();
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
    invalidateRoute();
    draft.mode = x;
    updateBadge();
    drawCart();
  }
  if (a === "remove-promo") {
    promo = null;
    draft.code = "";
    return drawCart();
  }
  if (a === "promo") {
    if (!draft.code?.trim()) return toast("Promokodni kiriting");
    return applyOffer(draft.code);
  }
});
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
    r.closesAt,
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
    if (event === "sync" && (customerSession || !identityReady)) {
      const oldId = customerSession?.id;
      const oldFav = JSON.stringify(customerSession?.favorites);
      await refreshCustomer();
      if (oldId !== customerSession?.id) {
        closeSheet();
        topbar();
        render();
      } else if (oldFav !== JSON.stringify(customerSession?.favorites))
        render();
    }
    if (event !== "orders") {
      const data = await api("menu");
      if (id !== generation) return;
      if (!freshMenu && menu) {
        $("#message").replaceChildren();
        menu = { ...menu, campaigns: [] };
      }
      freshMenu = true;
      save("menu-v30", { time: Date.now(), data });
      scheduleMenu(data);
      if (JSON.stringify(menu) !== JSON.stringify(data)) {
        const previousTotal = menu && totals().total;
        if (promo && !busy) {
          try {
            const checking = promo.code;
            const checked = await api("promo/validate", { code: checking });
            if (id !== generation || promo?.code !== checking) return;
            promo = checked;
          } catch (err) {
            if (err.status === 404) {
              promo = null;
              draft.code = "";
              toast(err.message);
            }
          }
        }
        if (id !== generation) return;
        const announcement = data.campaigns.find(
          (c) =>
            c.announce &&
            !read("seen-" + promoKey(c), false) &&
            !activeOffers().some((old) => promoKey(old) === promoKey(c)),
        );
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
        if (
          promoNotifications() &&
          announcement &&
          event === "menu" &&
          previousTotal !== undefined
        )
          toast("Yangi aksiya · " + (announcement.title || announcement.code));
        if (
          dialog.open &&
          view === "location" &&
          locationReturnToCart &&
          previousTotal !== totals().total
        ) {
          clearMaps();
          drawCart();
          toast("Summa yangilandi. Savatni tekshiring.");
        }
        if (dialog.open && view === "cart" && !busy) {
          if (step === 3 && previousTotal !== totals().total) step = 1;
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
        save("orders-cache", { owner: customerSession?.id ?? "guest", orders });
        if (customerSession) void loadWallet().catch(failure);
        if (dialog.open && view === "orders") track();
        if (dialog.open && view === "ticket") track(ticketId);
        if (dialog.open && view === "cart" && !busy) drawCart();
      }
      updateBadge();
    }
  } catch (err) {
    failure(err);
    if (!menu) {
      $("#results").innerHTML = btn("retry", "Qayta urinish", "primary");
      $("footer").innerHTML =
        '<div class="footer-bottom"><div class="wrap">Qaroqchi Pizza <span class="clock">Beruniy <time id="beruniy"></time></span></div></div>';
      tickClock();
    }
  }
}
window.addEventListener("storage", (e) => {
  if (registrationRequired && e.key === "qaroqchi-identity-change") {
    stopEvents?.();
    identityReady = false;
    orderGeneration++;
    document.body.replaceChildren();
    history.replaceState(null, "", "/");
    location.reload();
    return;
  }
  if (e.key === "qaroqchi-cart") {
    if (view === "location" && locationReturnToCart) {
      clearMaps();
      view = "cart";
    }
    cart = read("cart", []);
    for (const p of products) syncProduct(p);
    updateBadge();
    if (dialog.open && view === "cart") {
      step = 1;
      drawCart();
    }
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
dialog.addEventListener("cancel", (e) => {
  if (busy || view === "welcome") e.preventDefault();
});

window.qpBack = () => {
  const askBox = $("dialog.qp-ask[open]");
  if (askBox) {
    askBox.dispatchEvent(new Event("cancel", { cancelable: true }));
    if (askBox.open) askBox.close();
    return true;
  }
  if (!dialog.open) return false;
  if (busy) return true;
  if (view === "location" && dialog.classList.contains("expanded"))
    $("[data-act=expand-map]").click();
  else if (view === "location") $('[data-act="location-back"]').click();
  else if (view === "cart") previousStep();
  else if (view === "welcome") return !registrationRequired;
  else closeSheet();
  return true;
};
let freshMenu = false,
  identityReady = false;
const preview = document.querySelector("#qp-preview")
  ? JSON.parse($("#qp-preview").textContent)
  : read("menu-v30", null);
function showCachedMenu() {
  if (
    preview &&
    preview.data?.restaurant?.tiers &&
    Date.now() - (preview.at || preview.time) < 86400000
  ) {
    try {
      menu = { ...preview.data, campaigns: [] };
      r = menu.restaurant;
      products = menu.products;
      topbar();
      render();
    } catch {
      menu = null;
      save("menu-v30", null);
    }
  }
}
async function boot() {
  try {
    await refreshCustomer();
  } catch (e) {
    failure(e);
    $("#results").innerHTML = btn("retry", "Qayta urinish", "primary");
    return;
  }
  if (!identityReady) return;
  if (
    !registrationRequired &&
    !read("welcomed", false) &&
    !savedContact &&
    !lastOtp
  )
    welcome();
  showCachedMenu();
  await refresh("menu");
  if (!freshMenu) {
    if (menu)
      $("#message").innerHTML =
        '<div class="warn">Saqlangan menyu. Narx va mavjudlikni yangilash uchun ' +
        btn("retry", "Qayta urinish", "light") +
        "</div>";
    return;
  }
  const attempt = read("attempt", null);
  if (!attempt || !(await recover(attempt).catch(() => false)))
    await refresh("orders");
  const tracking = read("tracking", null);
  if (!dialog.open && location.hash) {
    if (location.hash === "#checkout/3") routePage("checkout/1", true);
    restorePage();
  } else if (
    !dialog.open &&
    orders.some((o) => o.id === tracking && !finished(o))
  )
    track(tracking);
  stopEvents?.();
  stopEvents = connect("", refresh);
}
boot();
window.addEventListener("online", () => {
  if (!stopEvents) boot();
});

function promoNotifications() {
  return !registrationRequired || customerSession?.preferences?.promos === true;
}
window.qpNotifications = () => {
  const preferences = customerSession?.preferences;
  return {
    promos: Boolean(preferences?.promos),
    orders:
      !identityReady || !customerSession || preferences?.orders === false
        ? []
        : orders.slice(0, 12).map((o) => {
            const end = orderDeadline(o)?.end;
            return [
              o.id,
              o.status,
              Boolean(end && end > 1e12 && serverNow() > end + 5 * 60000),
            ];
          }),
  };
};
