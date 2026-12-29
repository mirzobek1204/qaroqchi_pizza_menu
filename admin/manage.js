"use strict";
const groups = {
  orders: "Buyurtmalar",
  customers: "Mijozlar",
  reviews: "Sharhlar",
  products: "Taomlar",
  categories: "Toifalar",
  promos: "Promokodlar",
  banners: "Bannerlar",
  android: "Android",
};
function archivePage() {
  return (
    '<section class="stack box" id="archive">' +
    select("kind", "Bo‘lim", Object.entries(groups), "orders") +
    select(
      "state",
      "Holat",
      [
        ["0", "Yozuvlar"],
        ["1", "Arxiv"],
        ["2", "O‘chirilgan buyurtmalar"],
      ],
      "0",
    ) +
    field("archive_search", "Qidiruv", "") +
    '<div id="archive-period" class="row"><label>Boshlanish<input type="date" id="from-day"></label><label>Tugash<input type="date" id="to-day"></label></div>' +
    '<div class="row"><button id="choose">Hammasini tanlash</button><button id="reset-selection">Tozalash</button></div><small>Amal tanlangan yozuvlarga qo‘llanadi. Moliyaviy tarix saqlanadi.</small><div id="selection" class="stack"></div><div id="archive-actions" class="stack"></div></section>'
  );
}
async function loadArchive() {
  const root = $("#archive");
  if (!root) return;
  const kind = $("[name=kind]", root).value,
    state = $("[name=state]", root).value;
  $("[name=kind]", root).onchange = $("[name=state]", root).onchange = () =>
    loadArchive().catch(failure);
  $("#selection").textContent = "Yuklanmoqda…";
  $("#archive-actions").replaceChildren();
  $("#archive-period").hidden = kind !== "orders" || state === "1";
  if (kind !== "orders" && state === "2") {
    $("[name=state]", root).value = "0";
    return loadArchive();
  }
  const items = await api("admin/archive?kind=" + kind + "&archived=" + state);
  if (
    !root.isConnected ||
    kind !== $("[name=kind]", root).value ||
    state !== $("[name=state]", root).value
  )
    return;
  const out = $("#selection"),
    search = $("[name=archive_search]", root);
  function filterRows() {
    out.innerHTML =
      items
        .filter(
          (i) =>
            kind !== "orders" ||
            state === "1" ||
            (["done", "cancelled"].includes(i.status) &&
              i.order_day >= $("#from-day").value &&
              i.order_day <= ($("#to-day").value || "9999-12-31")),
        )
        .filter(
          (i) =>
            String(i.label || "")
              .toLowerCase()
              .includes(search.value.trim().toLowerCase()) ||
            String(i.id).includes(search.value),
        )
        .map(
          (i) =>
            '<label class="entry row"><input type="checkbox" value="' +
            i.id +
            '"><span>#' +
            i.id +
            " · " +
            esc(i.label || i.rating || "—") +
            "</span></label>",
        )
        .join("") || "<small>Yozuvlar topilmadi</small>";
  }
  search.oninput = $("#from-day").onchange = $("#to-day").onchange = filterRows;
  filterRows();
  $("#choose").onclick = () =>
    $$("input", out).forEach((i) => (i.checked = true));
  $("#reset-selection").onclick = () =>
    $$("input", out).forEach((i) => (i.checked = false));
  $("#archive-actions").innerHTML =
    state === "2"
      ? '<button value="unhide">Tiklash</button><label>Butunlay olib tashlash uchun bosh administrator paroli<input type="password" autocomplete="current-password" id="reauth"></label><button class="red" value="remove">Ish ro‘yxatidan butunlay olib tashlash</button>'
      : state === "0"
        ? '<button class="primary" value="archive">Arxivga o‘tkazish</button>' +
          (kind === "orders"
            ? '<button value="hide">O‘chirilganlarga o‘tkazish</button>'
            : "")
        : '<button class="primary" value="restore">Tiklash</button>' +
          (["android", "banners", "categories"].includes(kind)
            ? '<button class="red" value="purge">Butunlay o‘chirish</button>'
            : "");
  $("#archive-actions").onclick = async (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    const ids = $$("input:checked", out).map((i) => +i.value);
    if (!ids.length || ids.length > 100)
      return toast("1–100 ta yozuvni tanlang");
    if (
      !(await ask(
        button.textContent + " · " + ids.length + " ta?",
        button.textContent,
      ))
    )
      return;
    button.disabled = true;
    try {
      await api("admin/archive", {
        kind,
        ids,
        action: button.value,
        ...(button.value === "remove"
          ? { confirm: true, password: $("#reauth").value }
          : {}),
        labels:
          kind === "banners"
            ? Object.fromEntries(items.map((i) => [i.id, i.label]))
            : undefined,
      });
      await loadArchive();
      await refresh();
      toast("Saqlandi");
    } catch (err) {
      failure(err);
    } finally {
      button.disabled = false;
    }
  };
}
function androidPage() {
  return (
    '<section class="stack" id="android"><div class="stack box" id="publish">' +
    select(
      "kind",
      "Yangi yozuv",
      [
        ["news", "E’lon"],
        ["release", "APK relizi"],
      ],
      "news",
    ) +
    field("title", "Sarlavha yoki versiya", "") +
    '<label>Matn<textarea name="text"></textarea></label><div class="stack" id="dates">' +
    field("from", "Boshlanish (Beruniy)", "", "type=datetime-local") +
    field("until", "Tugash", "", "type=datetime-local") +
    '</div><div id="build" class="stack" hidden>' +
    field("code", "Build", "", "type=number") +
    field("size", "Hajmi (bayt)", "", "type=number") +
    field("sha256", "SHA-256", "") +
    field("url", "GitHub APK havolasi", "", "type=url") +
    toggle("mandatory", "Majburiy", false) +
    '</div><button class="primary" id="publish-save">Saqlash</button></div><div id="versions" class="stack"></div></section>'
  );
}
async function loadAndroid() {
  const root = $("#publish"),
    list = $("#versions");
  if (!root) return;
  const el = (k) => $("[name=" + k + "]", root);
  let editing = null;
  el("kind").onchange = () => {
    $("#build").hidden = el("kind").value !== "release";
    $("#dates").hidden = !$("#build").hidden;
  };
  $("#publish-save").onclick = async (e) => {
    const body = Object.fromEntries(
      $$("[name]", root).map((i) => [i.name, i.value]),
    );
    e.target.disabled = true;
    try {
      await api("admin/android", {
        ...body,
        action: editing ? "edit" : "create",
        id: editing,
        size: +body.size,
        code: +body.code,
        mandatory: el("mandatory").checked,
      });
      if (page === "android") draw();
      toast("Saqlandi");
    } catch (err) {
      failure(err);
    } finally {
      e.target.disabled = false;
    }
  };
  const { items, stats, audit } = await api("admin/android");
  if (!list.isConnected) return;
  list.innerHTML =
    `<details><summary>Relizlar tarixi · ${audit.length}</summary>${audit.map((a) => `<p>${esc(localStamp(a.at))} · #${a.subject} · ${esc(a.action)}</p>`).join("")}</details>` +
    "<h3>Versiya tekshiruvlari</h3>" +
    stats
      .map(
        (s) =>
          "<small>Build " +
          s.build +
          " · " +
          s.checks +
          " ta · " +
          esc(localStamp(s.seen_at)) +
          "</small>",
      )
      .join("") +
    "<h3>Reliz va e’lonlar</h3>" +
    items
      .map(
        (r) =>
          '<article class="box stack"><b>' +
          esc(r.title) +
          " · " +
          (r.active ? "Faol" : "Qoralama / nofaol") +
          "</b><small>" +
          esc(localStamp(r.created_at)) +
          (r.code ? " · Build " + r.code + " · " + r.size + " B" : "") +
          "</small><p>" +
          esc(r.text) +
          (r.code
            ? '</p><p style="overflow-wrap:anywhere">' +
              esc(r.url) +
              "<br>SHA-256 · " +
              esc(r.sha256) +
              "<br>" +
              (r.mandatory ? "Majburiy" : "Ixtiyoriy")
            : "") +
          '</p><button data-id="' +
          r.id +
          '">' +
          (r.active ? "To‘xtatish" : "Hamma uchun faollashtirish") +
          "</button>" +
          (r.kind === "news"
            ? '<button data-edit="' + r.id + '">Tahrirlash</button>'
            : "") +
          "</article>",
      )
      .join("");
  list.onclick = async (e) => {
    const r = items.find(
      (i) => i.id === +(e.target.dataset.id || e.target.dataset.edit),
    );
    if (!r) return;
    if (e.target.dataset.edit) {
      editing = r.id;
      el("kind").value = "news";
      el("kind").disabled = true;
      el("kind").onchange();
      el("title").value = r.title;
      el("text").value = r.text;
      const date = (t) => new Date(t + 18000000).toISOString().slice(0, 16);
      el("from").value = r.from ? date(r.from) : "";
      el("until").value = r.until < 8640000000000000 ? date(r.until) : "";
      el("title").focus();
      return;
    }
    if (
      !(await ask(
        r.title + " · " + e.target.textContent + "?",
        e.target.textContent,
      ))
    )
      return;
    try {
      await api("admin/android", {
        action: r.active ? "deactivate" : "activate",
        id: r.id,
      });
      if (page === "android") draw();
    } catch (err) {
      failure(err);
    }
  };
}
