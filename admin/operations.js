// The filter controls live outside the regions updated by SSE.
let statsData,
  chart = "revenue",
  dateFrom = "",
  dateTo = "",
  orderPage = 1,
  searchProduct = "",
  detailOrder,
  menuTimer,
  analyticsTimer,
  listTimer;
let catalogLoad,
  revision = 0,
  catalogSeq = 0,
  reportSeq = 0,
  listSeq = 0;
const pages = { reviews: 1, customers: 1 };
const todayLocal = () => localStamp(serverNow()).slice(0, 10);
const dates = (from = "", to = "") =>
  field("from", "Dan", from, 'type="date"') +
  field("to", "Gacha", to, 'type="date"');
const periodsList = [
  ["today", "Bugun"],
  ["yesterday", "Kecha"],
  ["week", "So‘nggi 7 kun"],
  ["month", "So‘nggi 30 kun"],
  ["mtd", "Shu oy"],
  ["year", "Shu yil"],
  ["custom", "Sana oralig‘i"],
];
const chartTitles = {
  revenue: "Yakunlangan savdo",
  volume: "Buyurtmalar soni",
  best: "Ko‘p sotilgan taomlar · dona",
  sizes: "Pitsa o‘lchamlari · dona",
  categories: "Toifalar · chegirmadan oldin",
  hours: "Eng faol soatlar",
  modes: "Yetkazish va olib ketish",
  buyers: "Yangi va qaytgan xaridorlar",
  ratings: "Mijozlar bahosi",
  promos: "Promokodlar · yakunlangan",
};
function metrics({ stats: s }) {
  const names = ["Bugun", "Kecha", "So‘nggi 7 kun", "Shu oy", "Shu yil"];
  const sales = s.sales.map(([now, prev], i) => {
    const delta = prev ? (now / prev - 1) * 100 : null;
    return `<div class="box"><span>${names[i]} · UZS</span><strong>${now.toLocaleString("ru-RU")}</strong><small class="${delta > 0 ? "up" : delta < 0 ? "red" : ""}">${delta == null ? "Taqqoslash yo‘q" : (delta > 0 ? "+" : "") + delta.toFixed(1) + "%"} </small></div>`;
  });
  const counters = [
    ["Jami buyurtma", s.orders],
    ["Faol", s.active],
    ["Yakunlangan", s.completed],
    ["Bekor qilingan", s.cancelled],
    ["O‘rtacha chek", s.average == null ? "—" : money(s.average)],
    ["Mijozlar", s.customers],
    ["O‘rtacha tayyorlash", s.avgPrep == null ? "—" : s.avgPrep + " daq."],
    ["O‘rtacha yetkazish", s.avgDrive == null ? "—" : s.avgDrive + " daq."],
    ["Qaytgan mijozlar", s.returning],
    ["Baho · " + s.reviews, s.rating ? "★ " + s.rating.toFixed(2) : "—"],
    ["Yetkazish", s.delivery],
    ["Olib ketish", s.pickup],
  ];
  return (
    sales.join("") +
    counters
      .map(
        ([title, value]) =>
          `<div class="box counter"><span>${title}</span><strong>${value}</strong></div>`,
      )
      .join("")
  );
}
function bars(rows, currency = false) {
  const max = rows.reduce((n, r) => Math.max(n, r[1]), 0);
  return max
    ? rows
        .map(
          ([title, n]) =>
            `<div class="barline"><div class="between"><span>${esc(title)}</span><b>${currency ? money(n) : n}</b></div><meter value="${n}" min="0" max="${max}"></meter></div>`,
        )
        .join("")
    : "<p>Tanlangan davrda ma’lumot yo‘q.</p>";
}
function charts() {
  if (!statsData) return;
  const d = statsData,
    el = $("#chart");
  if (!el) return;
  const top = el.scrollTop;
  const html = bars(d.charts[chart], ["revenue", "categories"].includes(chart));
  if (el.lastHTML !== html) {
    el.innerHTML = html;
    el.lastHTML = html;
    el.scrollTop = top;
  }
  $("#results").textContent =
    `${d.span.from} — ${d.span.to}  ·  ${d.placed} buyurtma  ·  ${d.sales} yakunlangan  ·  ${money(d.revenue)}  ·  Chegirma ${money(d.discount)} · Bonus ${money(d.bonus)}`;
}
function reporting() {
  return `<section class="box stack"><div class="between"><h2>Tahlil</h2>${page === "reports" ? '<a hidden id="excel" class="btn primary" download>' + icon("download", 17) + " Excel · 11 varaq</a>" : ""}</div>
 <div class="filters row" id="periods">${select("range", "Davr", periodsList, period)}${select("graph", "Ko‘rsatkich", Object.entries(chartTitles), chart)}<div id="custom" class="row filters" ${period === "custom" ? "" : "hidden"}>${dates(dateFrom || todayLocal(), dateTo || todayLocal())}</div></div>
 <small id="results">Yuklanmoqda…</small><div class="chart" id="chart"></div>
 <small>Asia/Tashkent · Savdo yakunlangan vaqt bo‘yicha hisoblanadi. To‘lov tasdig‘i va foyda alohida hisoblanadi.</small></section>`;
}
function dashboard() {
  return (
    businessStatus(catalog.restaurant) +
    `<div class="metrics" id="numbers">${statsData ? metrics(statsData) : "Yuklanmoqda…"}</div><small>Foizlar oldingi mos davrga nisbatan. Buyurtma va mijozlar soni barcha davrlar uchun.</small><div class="workspace"><div class="stack"><div class="between recent"><h2>So‘nggi buyurtmalar</h2>${btn("tab:orders", "Barchasi " + icon("arrow-right", 18), "plain red")}</div><section id="recent">${cards(all.slice(0, 4))}</section></div>` +
    reporting() +
    "</div>"
  );
}
function reportsView() {
  return (
    reporting() +
    '<div class="box stack"><h3>Oxirgi amallar</h3><div class="chart" id="audit"></div></div>'
  );
}
async function report() {
  if (!$("#chart")) return;
  const id = ++reportSeq;
  const params = new URLSearchParams({
    period,
    from: dateFrom || todayLocal(),
    to: dateTo || todayLocal(),
  });
  try {
    const d = await api("admin/analytics?" + params);
    if (id !== reportSeq || !$("#chart")) return;
    if ($("#numbers")) {
      const temp = document.createElement("template");
      temp.innerHTML = metrics(d);
      const grid = $("#numbers");
      if (!grid.children.length) grid.replaceChildren(temp.content);
      else
        [...temp.content.children].forEach((item, i) => {
          if (!item.isEqualNode(grid.children[i]))
            grid.children[i].replaceWith(item);
        });
    }
    statsData = d;
    charts();
    if ($("#excel")) {
      $("#excel").href = "/api/admin/report.xlsx?" + params;
      $("#excel").hidden = false;
      const history = await api("admin/activity");
      if (id === reportSeq && $("#audit"))
        $("#audit").innerHTML =
          history
            .map(
              (item) =>
                `<div class="between"><small>${dateTime(item.at)} · ${esc(item.username)}</small><b>${esc(item.action)} ${item.subject || ""}</b></div>`,
            )
            .join("") || "Hali amallar yo‘q";
    }
  } catch (e) {
    if (id === reportSeq && $("#results")) {
      $("#results").textContent = e.message;
      $("#chart").replaceChildren();
      if ($("#excel")) $("#excel").hidden = true;
    }
    handleError(e);
  }
}
function updateReport() {
  clearTimeout(analyticsTimer);
  if ($("#chart")) analyticsTimer = setTimeout(report, 100);
}
function reviewView() {
  return `<div class="row filters" id="search">${select("rating", "Baho", [["", "Barchasi"], ...[5, 4, 3, 2, 1].map((v) => [v, v + " ★"])], "")}${dates()}</div><div class="box stack" id="ratingStats"></div><section id="list">Yuklanmoqda…</section>`;
}
function customerView() {
  return `<div class="row filters" id="search"><input id="customer-query" aria-label="Mijoz" name="q" maxlength="90" placeholder="Ism yoki telefon">${select(
    "segment",
    "Xaridlar",
    [
      ["", "Barchasi"],
      ["new", "Xaridsiz"],
      ["once", "Bir marta"],
      ["returning", "Qaytgan"],
    ],
    "",
  )}<small>Ro‘yxatdan o‘tgan</small>${dates()}</div><section id="list">Yuklanmoqda…</section>`;
}
function categoryView() {
  return `<div class="box stack"><div class="between"><h2>Toifalar</h2>${btn("categories", "Boshqarish", "primary")}</div>${catalog.categories.map((c) => `<div class="between"><b>${esc(c.name)}</b>${btn("group:" + c.id, catalog.products.filter((p) => p.category_id === c.id && p.is_active).length + " ta mahsulot " + icon("chevron-right"), "light")}</div>`).join("")}</div>`;
}
function reviewRows({ rows, distribution }) {
  const count = distribution.reduce((n, d) => n + d.n, 0);
  const avg = distribution.reduce((n, d) => n + d.n * d.rating, 0) / count;
  $("#ratingStats").innerHTML =
    `<h3>${count ? "★ " + avg.toFixed(2) + " · " : ""}${count} ta sharh</h3>` +
    bars(
      [5, 4, 3, 2, 1].map((n) => [
        n + " ★",
        distribution.find((d) => d.rating === n)?.n || 0,
      ]),
    );
  return rows
    .slice(0, 12)
    .map(
      (r) =>
        `<article class="box stack"><div class="between">${btn("order-detail:" + r.order_id, "#" + esc(r.order_number), "plain red")}<small>${dateTime(r.created_at)}</small></div><b class="stars">${"★".repeat(r.rating)} ${r.rating}/5</b><p>${esc(r.comment)}</p></article>`,
    )
    .join("");
}
function pager(p, more) {
  return p > 1 || more
    ? `<div class="row pagination">${p > 1 ? btn("page:" + (p - 1), "Oldingi", "light") : ""}${p}${more ? btn("page:" + (p + 1), "Keyingi", "light") : ""}</div>`
    : "";
}
function orderFilters() {
  return (
    filter ||
    query ||
    orderPage !== 1 ||
    $$("#search [name]").some((el) => el.value)
  );
}
async function loadList() {
  const el = $("#list");
  if (!el) return;
  const seq = ++listSeq;
  if (page === "orders" && !orderFilters()) {
    el.innerHTML = board(all);
    return;
  }
  const p = page === "orders" ? orderPage : pages[page];
  const params = new URLSearchParams({ page: p });
  for (const f of $$("#search [name]"))
    if (f.value.trim()) params.set(f.name, f.value.trim());
  if (page === "orders") {
    if (filter) params.set("status", filter);
    if (query.trim()) params.set("q", query.trim());
  }
  try {
    const list = await api("admin/" + page + "?" + params);
    if (seq !== listSeq || !el.isConnected) return;
    if (page === "orders")
      el.innerHTML = cards(list.slice(0, 20)) + pager(p, list.length > 20);
    else {
      const html =
        page === "reviews" ? reviewRows(list) : customerRows(list.slice(0, 12));
      el.innerHTML =
        '<div class="ordergrid">' +
        (html || "<p>Ma’lumot topilmadi</p>") +
        "</div>" +
        pager(p, (list.rows || list).length > 12);
    }
  } catch (e) {
    if (seq === listSeq) el.textContent = e.message;
    handleError(e);
  }
}
function searchList(reset = true) {
  if (reset) {
    if (page === "orders") orderPage = 1;
    else pages[page] = 1;
  }
  clearTimeout(listTimer);
  listSeq++;
  listTimer = setTimeout(loadList, reset ? 120 : 20);
}
function filtersChanged(e) {
  const f = e.target;
  if (f.closest("#periods")) {
    if (f.name === "graph") {
      chart = f.value;
      charts();
      return;
    }
    period = $("[name=range]").value;
    $("#custom").hidden = period !== "custom";
    dateFrom = $("#custom [name=from]").value;
    dateTo = $("#custom [name=to]").value;
    if ($("#excel")) $("#excel").hidden = true;
    report();
  }
  if (f.closest("#search")) searchList();
}
document.addEventListener("change", filtersChanged);
const smallScreen = matchMedia("(max-width:860px)");
function drawer(open) {
  const mobile = smallScreen.matches;
  document.body.classList.toggle("drawer-open", mobile && open);
  $("aside").inert = mobile && !open;
  $("main").inert = mobile && open;
  $("header button").setAttribute(
    "aria-expanded",
    mobile ? !!open : !document.body.classList.contains("narrow"),
  );
  if (mobile && open) $("aside .chosen")?.focus();
}
smallScreen.addEventListener("change", () => drawer(false));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && document.body.classList.contains("drawer-open")) {
    drawer(false);
    $("header button").focus();
  }
});
function health(ok) {
  const el = $("#health");
  if (el.classList.contains("up") === ok && $("#network").hidden === ok) return;
  el.textContent = ok ? "Jonli" : "Ulanish…";
  el.classList.toggle("up", ok);
  $("#network").hidden = ok;
}
function handleError(e) {
  if (e.status === 401) signOut(false);
  else failure(e);
}
function soundForm() {
  const { volume, mute, enabled, tone } = audio.state();
  return `<div class="stack"><h3>Bildirishnomalar</h3><small>Yangi buyurtma ochib ko‘rilmaguncha signal har 3 soniyada takrorlanadi. Brauzerni ochiq saqlang.</small>${select("tone", "Signal", Object.entries(tones), tone)}<label>Ovoz balandligi <output>${volume}%</output><input type="range" name="volume" value="${volume}" min="0" max="100"></label><div class="row">${btn(enabled && !mute ? "mute" : "enable", !enabled || mute ? "Ovozni yoqish" : "Ovozni o‘chirish", "light")}${btn("test", "Ovozni sinash", "primary")}</div></div>`;
}
function orderActions(o) {
  return `<div id="order-actions">${o.status === "new" && !o.admin_seen ? btn("ack:" + o.id, "Xabarni tasdiqlash", "light full") : ""}${deadline(o)}${live(o) ? `<details><summary>Vaqtni belgilash</summary><label>Tayyorlash (daqiqa)<input id="prep" type="number" min="1" max="360" list="times" value="${o.prep_minutes || ""}"></label><datalist id="times">${[10, 15, 20, 30, 45, 60].map((m) => '<option value="' + m + '">').join("")}</datalist>${o.mode === "delivery" ? '<label>Yetkazish (daqiqa)<input id="travel" type="number" value="' + (o.travel_minutes || 0) + '"></label>' : ""}${btn("estimate:" + o.id, "Vaqtni saqlash", "light")}</details>` : ""}${Object.entries(
    o.timeline || { new: o.created_at, [o.status]: o.updated_at },
  )
    .map(
      ([status, time], i, rows) =>
        `<div class="between"><span>${statusText({ ...o, status })}</span><small>${localStamp(time)}${rows[i + 1] ? " · " + Math.floor((Date.parse(rows[i + 1][1]) - Date.parse(time)) / 60000) + " daq." : ""}</small></div>`,
    )
    .join(
      "",
    )}${o.cancel_reason ? '<p class="red">' + esc(o.cancel_reason) + "</p>" : ""}${live(o) ? btn("advance:" + o.id + ":" + steps(o)[steps(o).indexOf(o.status) + 1], o.status === "new" ? "Buyurtmani qabul qilish" : "Keyingi holat", "primary full") : ""}${btn("print", icon("printer", 17) + "Chek chiqarish", "light full")}</div>`;
}
function statusUpdate(order) {
  if (order?.id !== detailOrder?.id || !$("#order-actions")) return;
  detailOrder = order;
  $(".order-detail .tag").outerHTML = statusTag(order);
  $("#order-actions").outerHTML = orderActions(order);
}
function orderLines(o) {
  let i = 0;
  return summary(o).replaceAll('<div class="between"><span>', () => {
    const item = o.items[i++],
      p = getProduct(item.product_id);
    return (
      '<div class="between">' +
      photo({ image: item.image || p?.image, name: "" }, "thumb") +
      '<span class="grow"><small>' +
      money(item.unit_price) +
      "</small><br>"
    );
  });
}
function orderAlerts() {
  audio.set(
    waiting()
      .filter((o) => !o.admin_seen)
      .map((o) => String(o.id) + "-" + o.created_at),
  );
  badges();
}
function updateRows(o) {
  if (page === "orders" && !orderFilters() && $("#list")) {
    const scroll = $$(".lane").map((el) => el.scrollTop);
    $("#list").innerHTML = board(all);
    $$(".lane").forEach((el, i) => (el.scrollTop = scroll[i] || 0));
    return;
  }
  const root =
    page === "home"
      ? $("#recent")
      : page === "orders" && !orderFilters()
        ? $("#list")
        : null;
  if (!root || !$(".ordergrid", root)) {
    if (page === "orders") searchList(false);
    return;
  }
  const max = page === "home" ? 4 : 20;
  const grid = $(".ordergrid", root);
  const before = grid.querySelector("[data-order='" + o.id + "']");
  const index = all.findIndex((v) => v.id === o.id);
  if (index < 0 || index >= max) return;
  const node = document.createElement("template");
  node.innerHTML = cards([o]);
  const row = node.content.querySelector("article");
  if (before) before.replaceWith(row);
  else {
    grid.querySelector(":scope > p")?.remove();
    grid.insertBefore(row, grid.children[index] || null);
    if (grid.children.length > max) grid.lastElementChild.remove();
    if (page === "orders" && all.length > 20 && !$(".pagination", root))
      root.insertAdjacentHTML("beforeend", pager(1, true));
  }
}
async function delta(event) {
  if (page === "archive" && event.kind === "menu") await loadArchive();
  const received = performance.timeOrigin + performance.now();
  const session = version;
  revision++;
  if (event.kind === "menu") {
    await updateCatalog(true);
    if (page === "reports") updateReport();
    return;
  }
  if (event.id) {
    const o = await api("admin/orders/" + event.id);
    if (session !== version || !audio) return;
    const prior = all.find((x) => x.id === o.id);
    if (
      prior &&
      (prior.updated_at > o.updated_at || (prior.review && !o.review))
    )
      return;
    all = [o, ...all.filter((x) => x.id !== o.id)]
      .sort((a, b) => b.id - a.id)
      .filter((v, i) => i < 36 || live(v));
    orderAlerts();
    updateRows(o);
    statusUpdate(o);
    if (event.committed)
      window.dispatchEvent(
        new CustomEvent("qp-order-visible", { detail: { ...event, received } }),
      );
    if (o.promo_code && o.status === "done")
      updateCatalog(true).catch(handleError);
  }
  if (page === "customers" || (page === "reviews" && event.kind === "review"))
    searchList(false);
  updateReport();
}
function scheduleCatalog() {
  clearTimeout(menuTimer);
  const r = catalog.restaurant,
    now = serverNow(),
    day = todayLocal();
  const midnight = Date.parse(day + "T00:00+05:00") + 86400000;
  const times = [
    midnight,
    r.pause,
    r.busy,
    r.nextOpening,
    ...[r.start, r.end].map((t) => Date.parse(day + "T" + t + "+05:00")),
    ...catalog.products.map((p) => p.stop_until),
    ...catalog.promos.flatMap((p) => [
      Date.parse(p.starts_at),
      Date.parse(p.expires_at),
    ]),
  ];
  menuTimer = setTimeout(
    () => {
      updateCatalog().catch(handleError);
      updateReport();
    },
    Math.min(...times.filter((t) => t > now)) - now + 100,
  );
}
function updateCatalog(force = false) {
  if (catalogLoad && !force) return catalogLoad;
  const request = fetchCatalog().finally(() => {
    if (request === catalogLoad) catalogLoad = null;
  });
  return (catalogLoad = request);
}
async function fetchCatalog() {
  const seq = ++catalogSeq;
  const menu = await api("admin/catalog");
  if (seq !== catalogSeq) return;
  catalog = menu;
  scheduleCatalog();
  if (!audio) return;
  if ($("#business-status"))
    $("#business-status").outerHTML = businessStatus(menu.restaurant);
  const settings = $("#settings");
  if (settings) {
    const box = document.createElement("div");
    box.innerHTML = settingsView();
    for (const f of settings.elements) {
      if (!f.name || f === document.activeElement || f.dataset.dirty) continue;
      const updated = box.querySelector("#settings").elements.namedItem(f.name);
      if (f.type === "checkbox") f.checked = updated.checked;
      else if (f.tagName === "SELECT") f.replaceChildren(...updated.children);
      else if (f.value !== updated.value) f.value = updated.value;
    }
  }
  if (["menu", "promo", "categories"].includes(page)) {
    const temp = document.createElement("div");
    temp.innerHTML = {
      menu: menuView,
      promo: promos,
      categories: categoryView,
    }[page]();
    if (page === "menu") {
      $(".menuitems").replaceWith($(".menuitems", temp));
      $("[name=catfilter]").replaceWith($("[name=catfilter]", temp));
      filterProducts();
    } else if (page === "promo") {
      $(".promo-metrics").replaceWith($(".promo-metrics", temp));
      $("#promo-list").replaceWith($("#promo-list", temp));
    } else $("#content").replaceChildren(...temp.children);
  }
}
async function refresh(afterLogin = false) {
  const session = version,
    rev = revision;
  try {
    const [list] = await Promise.all([
      api("admin/orders?feed=1"),
      updateCatalog(),
    ]);
    if (session !== version) return;
    if (rev !== revision) return refresh();
    all = list;
    if (!audio) {
      $("#login").innerHTML = "";
      $("#panel").hidden = false;
      audio = alerts(tools);
      draw();
      clockTimer = setInterval(updateTimers, 15000);
      stopStream = connect("admin/", refresh, delta, health);
    } else {
      if (page === "home") $("#recent").innerHTML = cards(all.slice(0, 4));
      if ($("#list")) await loadList();
      if ($("#order-actions") && detailOrder)
        statusUpdate(
          all.find((o) => o.id === detailOrder.id) ||
            (await api("admin/orders/" + detailOrder.id)),
        );
      updateReport();
    }
    if (audio) orderAlerts();
  } catch (e) {
    if (e.status === 401 || !audio) {
      signOut(false);
      if (e.status === 401 && afterLogin === true)
        toast("Sessiya saqlanmadi. Cookie ruxsatini tekshiring.");
      else if (e.status !== 401) failure(e);
    } else health(false);
  }
}
function filterProducts() {
  for (const el of $$(".menuitems .entry"))
    el.hidden = !el.textContent
      .toLowerCase()
      .includes(searchProduct.toLowerCase());
}
