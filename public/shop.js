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
const draft = {
  mode: "delivery",
  name: "",
  phone: "+998 ",
  address: "",
  entrance: "",
  comment: "",
  payment: "naqd",
};
const by = (id) => products.find((p) => p.id === Number(id));
const size = (p) => p.sizes.find((s) => s.id === selected[p.id]) || p.sizes[0];
const price = (p, s = size(p)) =>
  Math.round((s.price * (100 - p.discount_percent)) / 100);
const text = (p) =>
  p.description || p.ingredients?.split(" В· ").join(", ") || p.category;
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
    nav("profile", "user-round", "Profil") +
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
const contacts = () =>
  `<div class="stack"><h3>Qaroqchi Pizza</h3><p>${esc(r.address)}</p><span>${icon("clock-3", 17)} ${r.start === r.end ? "Kun-u tun" : r.start + " вЂ“ " + r.end}${r.minutes ? " В· Tayyorlash " + r.minutes + " daqiqa" : ""}</span>${r.phones.map((n) => `<a href="tel:${esc(n.replace(/\s/g, ""))}">${icon("phone", 16)} ${esc(n)}</a>`).join("")}<div class="row">${["instagram", "telegram"].map((k) => (r[k] ? `<a href="${esc(r[k])}" rel="noopener" target="_blank">${k === "instagram" ? "Instagram" : "Telegram"}</a>` : "")).join("")}</div></div>`;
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
      `<span class="grow">${esc(p.name)}<strong>${p.is_available ? (size(p) ? money(price(p)) : "Narxni soвЂrang") : "Tugagan"}</strong></span>` +
      icon("plus", 18),
    "mini",
  );
}
function hero() {
  const picks = products.filter((p) => p.is_featured && p.is_available);
  const fallback = [
    [
      "/assets/food/0.webp",
      "Issiq pitsa",
      "Yangi pishirilgan, cho‘ziluvchan pishloq bilan",
    ],
    [
      "/assets/food/14.webp",
      "Premium cheeseburger",
      "Yumshoq bulochka va shirali go‘sht",
    ],
    [
      "/assets/food/20.webp",
      "Grilda tayyorlangan doner",
      "Mazali go‘sht, yangi sabzavotlar",
    ],
    ["/assets/food/26.webp", "Yangi lavash", "Issiq, to‘yimli va tez tayyor"],
  ];
  const managed = (r.banners || [])
    .filter((x) => x.image)
    .slice(0, 4)
    .map((x, i) => [
      x.image,
      x.title || fallback[i][1],
      x.subtitle || fallback[i][2],
    ]);
  heroSlides = managed.length === 4 ? managed : fallback;
  slide = Math.max(0, Math.min(slide, heroSlides.length - 1));
  const layers = heroSlides
    .map(
      ([image], i) =>
        `<img class="hero-layer ${i === slide ? "active" : ""}" src="${esc(image)}" alt="" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}>`,
    )
    .join("");
  return `<section class="hero" id="hero" aria-roledescription="carousel" aria-label="Qaroqchi Pizza taqdimoti"><div class="hero-stage">${layers}</div><div class="hero-shade"></div><div class="copy"><span class="eyebrow">${icon("compass", 18)} HAQIQIY TA'M · QAROQCHI PIZZA</span><h1>Eng mazali taomlar <span>siz uchun!</span></h1><p>Sevimli taomingizni tanlang va bir necha qadamda buyurtma bering.</p>${btn("home", "Menyuni ko‘rish " + icon("arrow-right", 18), "primary hero-cta")}<div class="hero-highlights"><span>${icon("bike", 16)} Tez yetkazib berish</span><span>${icon("badge-check", 16)} Sifatli mahsulotlar</span><span>${icon("chef-hat", 16)} Professional oshpazlar</span></div></div><div class="hero-controls"><div class="hero-progress">${heroSlides.map((_, i) => `<button type="button" data-act="slide:${i}" class="${i === slide ? "on" : ""}" aria-label="${i + 1}-slayd"><i></i></button>`).join("")}</div>${btn("slide:" + (slide - 1), icon("chevron-left"), "round", "Oldingi slayd")}${btn("slide:" + (slide + 1), icon("chevron-right"), "round", "Keyingi slayd")}${btn("hero-pause", icon("pause"), "round hero-pause", "Pauza")}</div></section><section class="hero-caption"><b>${esc(heroSlides[slide][1])}</b><span>${esc(heroSlides[slide][2])}</span></section>`;
}
function startHero() {
  clearInterval(heroTimer);
  const root = $("#hero");
  if (
    !root ||
    heroSlides.length < 2 ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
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
  heroTimer = setInterval(() => {
    if (!document.hidden && !paused && !heroPaused) advance(slide + 1);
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
  return `<article class="card">${fav(p)}${btn("product:" + p.id, photo(p) + `<h3>${esc(p.name)}</h3>`, "cover")}<p>${esc(text(p))}</p>${sizes(p)}<div class="between buy">${size(p) && p.is_available ? `<strong>${money(price(p))}</strong>${btn("add:" + p.id, icon("plus"), "primary", "Savatga qoвЂshish")}` : btn("product:" + p.id, p.is_available ? "Narxni soвЂrang" : "Tugagan", "full")}</div></article>`;
}
function promoSection() {
  if (!r?.address) return "";
  return `<section class="promo-grid" aria-label="Qaroqchi Pizza afzalliklari"><div class="promo-main"><img src="/assets/banner.webp" alt="Issiq pitsa" loading="lazy"><div class="promo-copy"><span class="eyebrow">QAROQCHI PIZZA</span><h2>Har doim issiq va mazali!</h2><p>Har bir buyurtma siz uchun yangi va mehr bilan tayyorlanadi.</p>${btn("home", "Menyuga o‘tish", "gold")}</div></div><div class="service-stack"><article><span class="service-icon">${icon("bike", 22)}</span><div><b>Tez yetkazib berish</b><p>Buyurtmangizni issiq holda yetkazamiz.</p></div></article><article><span class="service-icon">${icon("map-pin", 22)}</span><div><b>Bizning manzilimiz</b><p>${esc(r.address)}</p></div></article></div></section>`;
}
function captainSection() {
  const picks = products.filter((p) => p.is_featured && p.is_available);
  return picks.length
    ? `<h2 class="heading">${icon("crown", 28)} Kapitan tanlovi</h2><div class="rail picks">${picks.map(featured).join("")}</div>`
    : "";
}
function footerMarkup() {
  const cats = menu?.categories || [];
  return `<div class="wrap footer-grid"><div class="footer-brand">${brand}<p>Sevimli taomlaringiz — har doim issiq va mazali!</p><div class="socials"><a href="${esc(r.instagram || "https://www.instagram.com/qaroqchi_pizza/")}" target="_blank" rel="noopener" aria-label="Instagram">${icon("instagram", 19)}</a><a href="${esc(r.telegram || "https://t.me/qaroqchi_pizza")}" target="_blank" rel="noopener" aria-label="Telegram">${icon("send", 19)}</a></div></div><div><h3>Menyu</h3><div class="footer-links">${cats.map((c) => btn("cat:" + c.id, esc(c.name), "plain")).join("")}</div></div><div><h3>Aloqa</h3><div class="footer-links">${(r.phones || ["+998 91 261 30 00", "+998 91 260 30 00"]).map((n) => `<a href="tel:${esc(n.replace(/\s/g, ""))}">${icon("phone", 16)} ${esc(n)}</a>`).join("")}<span>${icon("clock-3", 16)} ${r.start === r.end ? "Kun-u tun" : esc(r.start + " — " + r.end)}</span><span class="availability-dot"><i></i>${r.reason ? "Hozir yopiq" : "Hozir ochiq"}</span></div></div><div class="location-card"><h3>Manzilimiz</h3><p>${icon("map-pin", 19)} ${esc(r.address)}</p><a class="gold call" href="tel:${esc((r.phones?.[0] || "").replace(/\s/g, ""))}">${icon("phone", 17)} Qo‘ng‘iroq qilish</a></div></div><div class="wrap footer-bottom"><span>© ${new Date().getFullYear()} Qaroqchi Pizza. Barcha huquqlar himoyalangan.</span><button type="button" class="scroll-top" data-act="top" aria-label="Yuqoriga qaytish">${icon("arrow-up", 17)}</button></div>`;
}
function render() {
  updateBadge();
  $(".hearts").classList.toggle("liked", onlyFav);
  $("#message").innerHTML = r.reason
    ? `<div class="warn">${esc(r.reason)} В· ${r.start} вЂ“ ${r.end}</div>`
    : "";
  $("#showcase").innerHTML = query || onlyFav ? "" : hero();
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
  const norm = (s) => s.toLowerCase().replace(/[вЂвЂ™'`]/g, "");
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
    `${!cat && !query && !onlyFav ? captainSection() + promoSection() : ""}${!cat && !query && !onlyFav && popular.length ? '<h2 class="heading">' + icon("flame") + ' KoвЂp buyurtma qilingan</h2><div class="rail picks">' + popular.map(featured).join("") + "</div>" : ""}<h2 class="heading">${esc(title)} <small>${list.length} ta</small>${query || onlyFav ? btn("home", "Tozalash", "plain red") : ""}</h2><div class="grid">${list.map(card).join("")}</div>${!list.length ? empty("Taom topilmadi") : ""}`;
  $("footer").innerHTML = footerMarkup();
}
const empty = (t) =>
  `<div class="empty stack"><img src="/assets/logo.webp" alt=""><h3>${t}</h3>${btn("home", "Menyuga qaytish", "primary")}</div>`;
const counter = (n, id) =>
  `<div class="row counter">${btn("qty:" + id + ":-1", icon(n === 1 && id !== "d" ? "trash-2" : "minus", 17), "plain", "Kamaytirish")}<b>${n}</b>${btn("qty:" + id + ":1", icon("plus", 17), "plain", "KoвЂpaytirish")}</div>`;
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
      ["QoвЂshimchalar", "Ichimliklar"].includes(x.category),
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
        ["QoвЂshimchalar", "Ichimliklar"].includes(x.category)),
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
    `<div class="detail"><div class="visual">${photo(p)}${fav(p)}</div><div class="stack"><h2>${esc(p.name)}</h2><p>${esc(p.ingredients)}</p>${p.description ? "<p>" + esc(p.description) + "</p>" : ""}${sizes(p)}${size(p) && p.is_available ? `<div class="between">${counter(detail.qty, "d")}<h3>${money(price(p) * detail.qty)}</h3></div><b>QoвЂshimcha tanlang</b><div class="rail extras">${extras.map((x) => btn("extra:" + x.id, photo(x) + esc(x.name) + "<small>+" + money(price(x)) + "</small>", detail.extra.has(x.id) ? "picked" : "")).join("")}</div><b>Sizga ham yoqishi mumkin</b><div class="rail extras related">${related.map((x) => btn("product:" + x.id, photo(x) + esc(x.name) + "<small>" + money(price(x)) + "</small>")).join("")}</div>${btn("confirm", "Savatga В· " + money(amount), "primary full confirm")}` : p.is_available && r.phones.length ? `<a class="btn primary" href="tel:${esc(r.phones[0])}">Narxni soвЂrang</a>` : "Hozir mavjud emas"}</div></div>`,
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
  const active = promo && sub >= promo.min_subtotal ? promo : null;
  const discount =
    active?.type === "percent" ? Math.round((sub * active.value) / 100) : 0;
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
  return `<div class="sizes">${btn("mode:delivery", icon("bike", 18) + "Yetkazish", draft.mode === "delivery" ? "active" : "", "", r.delivery ? "" : "disabled")}${btn("mode:pickup", icon("store", 18) + "Olib ketish", draft.mode === "pickup" ? "active" : "", "", r.pickup ? "" : "disabled")}</div>${draft.mode === "delivery" ? field("address", "Manzil", 250, 'required minlength="4" autocomplete="street-address"') + field("entrance", "Xonadon yoki kirish yoвЂlagi", 100) + btn("gps", icon("navigation", 17) + (draft.lat != null ? "Joylashuvni olib tashlash" : "Joylashuvni yuborish"), "light") : "<p>" + esc(r.address) + "</p>"}`;
}
function drawCart() {
  view = "cart";
  const { items, sub, discount, fee, total, active } = totals();
  const blocked = r.reason || !r[draft.mode] || items.some((x) => x.invalid);
  sheet(
    `<h2>Savat</h2>${!items.length ? empty("Savat boвЂsh") : `<form id="checkout" class="stack">${btn("clear", "Savatni boвЂshatish", "plain red clear")}${items.map(({ p, s, qty, price, invalid }, i) => `<div class="line row">${p ? photo(p) : ""}<div class="grow stack"><div class="between"><b>${esc(p?.name || "Mavjud emas")}</b>${btn("remove:" + i, icon("trash-2", 18), "plain red", "Olib tashlash")}</div>${invalid ? '<span class="red">Mavjud emas</span>' : ""}${p && p.sizes.length > 1 ? `<select aria-label="OвЂlcham" data-item="${i}">${p.sizes.map((z) => `<option value="${z.id}" ${z === s ? "selected" : ""}>${esc(z.label)}</option>`).join("")}</select>` : esc(s?.label)}<div class="between">${counter(qty, i)}<b>${money(price * qty)}</b></div></div></div>`).join("")}<h3>Buyurtma maвЂ™lumotlari</h3>${r.minutes ? "<small>Tayyorlash vaqti В· " + r.minutes + " daqiqa</small>" : ""}${locationFields()}${field("name", "Ismingiz", 70, 'required minlength="2" autocomplete="name"')}${field("phone", "Telefon raqami", 24, 'required type="tel" autocomplete="tel"')}${field("comment", "Izoh", 500)}<label>ToвЂlov usuli<select name="payment"><option value="naqd">Naqd pul</option></select></label><div class="row"><input name="code" maxlength="24" aria-label="Promokod" placeholder="Promokod" value="${esc(promo?.code || draft.code)}">${btn("promo", promo ? "Bekor qilish" : "QoвЂllash")}</div>${promo && !active ? "<small>Minimal summa " + money(promo.min_subtotal) + "</small>" : ""}<div class="between">Taomlar<b>${money(sub)}</b></div>${discount ? '<div class="between">Chegirma<b>в€’' + money(discount) + "</b></div>" : ""}<div class="between">${draft.mode === "pickup" ? "Olib ketish" : "Yetkazish"}<b>${money(fee)}</b></div>${blocked ? '<div class="warn">' + esc(r.reason || "Tanlovni tekshiring") + "</div>" : ""}<div class="sticky"><button class="primary full" ${blocked || busy ? "disabled" : ""}>Buyurtma berish В· ${money(total)}</button></div></form>`}`,
    "drawer",
  );
}
function track() {
  view = "orders";
  sheet(
    `<h2>Buyurtmalarim</h2>${
      orders.length
        ? orders
            .map(
              (o) =>
                `<section class="ticket stack"><div class="between"><b>#${o.order_number}</b>${statusTag(o)}</div><small>${dateTime(o.created_at)} В· ${o.mode === "delivery" ? "Yetkazish" : "Olib ketish"}</small>${
                  o.status === "cancelled"
                    ? "<p>" + esc(o.cancel_reason) + "</p>"
                    : `<ol>${steps(o)
                        .map(
                          (s, i) =>
                            `<li class="${i <= steps(o).indexOf(o.status) ? "reached" : ""}">${statusText(o, s)}</li>`,
                        )
                        .join("")}</ol>`
                }${summary(o)}${o.status === "new" ? btn("cancel:" + o.id, "Bekor qilish", "light") : ""}</section>`,
            )
            .join("")
        : empty("Hozircha buyurtma yoвЂq")
    }`,
    "drawer",
  );
}
dialog.addEventListener("input", (e) => {
  if (e.target.name) {
    draft[e.target.name] = e.target.value;
    updateBadge();
  }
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
  if (a === "slide") {
    slide = (+x + heroSlides.length) % heroSlides.length;
    $("#showcase").innerHTML = hero();
    startHero();
  }
  if (a === "hero-pause") {
    heroPaused = !heroPaused;
    const root = $("#hero");
    if (root) {
      const pauseButton = $(".hero-pause", root);
      if (pauseButton)
        pauseButton.innerHTML = icon(heroPaused ? "play" : "pause");
    }
  }
  if (a === "top") {
    window.scrollTo({ top: 0, behavior: "smooth" });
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
    save("fav", [...favorites]);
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
    toast("Savatga qoвЂshildi");
  }
  if (a === "qty" && x === "d") {
    detail.qty = Math.max(1, Math.min(50, detail.qty + Number(y)));
    drawProduct();
  } else if (["qty", "remove", "clear"].includes(a)) {
    if (a === "clear") {
      if (!confirm("Savat boвЂshatilsinmi?")) return;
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
  if (a === "profile") {
    view = "profile";
    sheet(
      '<div class="stack"><h2>Profil</h2>' +
        field("name", "Ismingiz", 70) +
        field("phone", "Telefon raqami", 24) +
        btn("location", "Manzilni tanlash") +
        btn("orders", "Buyurtmalarim") +
        btn("favorites", "Sevimlilar") +
        contacts() +
        "</div>",
    );
  }
  if (a === "location") {
    view = "location";
    sheet(
      '<div class="stack"><h2>Manzil</h2>' +
        locationFields() +
        btn("close", "Tayyor", "primary") +
        "</div>",
    );
  }
  if (a === "mode") {
    draft.mode = x;
    delete draft.lat;
    delete draft.lng;
    updateBadge();
    if (view === "cart") drawCart();
    else $(".location").click();
  }
  if (a === "gps") {
    if (draft.lat != null) {
      delete draft.lat;
      delete draft.lng;
      b.textContent = "Joylashuvni yuborish";
    } else
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (draft.mode === "delivery") {
            draft.lat = pos.coords.latitude;
            draft.lng = pos.coords.longitude;
            b.textContent = "Joylashuvni olib tashlash";
          }
        },
        () => toast("Joylashuv aniqlanmadi. Manzilni yozing"),
        { timeout: 10000 },
      );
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
    if (event !== "orders") {
      const data = await api("menu");
      if (id !== generation) return;
      if (JSON.stringify(menu) !== JSON.stringify(data)) {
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
refresh().then(() => connect("", refresh));
