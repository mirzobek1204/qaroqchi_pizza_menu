"use strict";
function comboFields(p) {
  const b = JSON.parse(p.bundle || "{}");
  const date = (v) => (v ? localStamp(v).replace(" ", "T") : "");
  const variants = catalog.products
    .filter((x) => x.id !== p.id && !x.bundle && x.is_active)
    .flatMap((x) => x.sizes.map((z) => ({ ...z, name: x.name })));
  return `<details ${p.bundle ? "open" : ""}><summary>Kombo va oilaviy to‘plam</summary>
 <div class="stack">${toggle("bundle", "To‘plam sifatida sotish", p.bundle)}<small>Kamida 2 dona tanlang. To‘plam uchun bitta yakuniy narx belgilang.</small>
 ${field("bundle_from", "Boshlanish · Toshkent", date(b.from), 'type="datetime-local"')}${field("bundle_to", "Tugash · Toshkent", date(b.to), 'type="datetime-local"')}
 <div class="parts">${variants.map((z) => field("part_" + z.id, esc(z.name) + " · " + esc(z.label), b.parts?.find((x) => x.sizeId === z.id)?.qty || 0, 'type="number" min="0" max="50"')).join("")}</div>
 ${p.bundle ? btn("delete-combo:" + p.id, "To‘plamni o‘chirish", "plain red") : ""}</div></details>`;
}
function businessPage() {
  return '<section id="business" class="stack">Yuklanmoqda…</section>';
}
const shiftFields = (label, h = {}) =>
  `<div class="shift row">${label}${field("start", "Ochilish", h.start || "", 'type="time"')}${field("end", "Yopilish", h.end || "", 'type="time"')}${toggle("closed", "Yopiq", h.closed ?? !h.start)}</div>`;
const holidayRow = (x = {}) =>
  shiftFields(
    field("day", "Maxsus sana", x.day, 'type="date" required') +
      '<button type="button" class="remove-day">×</button>',
    x,
  );
async function businessView() {
  const root = $("#business");
  const { calendar: c, loyalty: l } = await api("admin/business");
  if (!root?.isConnected) return;
  const today = localStamp(serverNow()).slice(0, 10);
  const variants = catalog.products.flatMap((p) =>
    p.sizes.map((z) => ({ ...z, name: p.name })),
  );
  const num = (k, t, v, max = 2000000000) =>
    field(k, t, v, 'type="number" min="0" max="' + max + '" required');
  root.innerHTML = `<h2>Moliya va boshqaruv</h2>
 <form class="box filters row" id="ledger-filter">${field("from", "Dan", today.slice(0, 8) + "01", 'type="date" required')}${field("to", "Gacha", today, 'type="date" required')}${select(
   "group",
   "Davr",
   [
     ["day", "Kunlik"],
     ["month", "Oylik"],
   ],
   "day",
 )}<button>Ko‘rsatish</button><a id="csv" class="red">CSV ↓</a></form>
 <div id="ledger" class="stack"></div>
 <details class="box"><summary>Xarajat qo‘shish</summary><form id="expense" class="stack">${field("day", "Sana", today, 'type="date" required')}${select(
   "category",
   "Tur",
   [
     ["packaging", "Qadoqlash"],
     ["delivery", "Yetkazish"],
     ["operating", "Operatsion"],
     ["other", "Boshqa"],
   ],
   "packaging",
 )}${num("amount", "Summa", "")}${field("note", "Izoh", "", "maxlength=200")}${submit()}</form></details>
 <details class="box"><summary>Tannarx · bir dona</summary><form class="stack" id="cost">${select(
   "id",
   "Mahsulot",
   variants.map((z) => [
     z.id,
     z.name +
       " · " +
       z.label +
       " · " +
       (z.unit_cost == null ? "—" : money(z.unit_cost)),
   ]),
   "",
 )}${field("cost", "Tannarx (bo‘sh — noma’lum)", "", 'type="number" min="0" max="100000000"')}${submit()}</form></details>
 <details class="box"><summary>Bonus sozlamalari</summary><form class="stack" id="loyalty">${toggle("enabled", "Faol", l.enabled)}${num("percent", "Keshbek %", l.percent ?? 0, 100)}${num("minimum", "Eng kam summa", l.minimum ?? 0)}${num("cap", "Bonus bilan to‘lash %", l.cap ?? 0, 100)}${num("days", "Yaroqlilik kuni · 0 cheksiz", l.days ?? 0, 3650)}${submit()}</form></details>
 <details class="box"><summary>Mijoz bonuslari</summary><form class="stack" id="adjust">${num("id", "Mijoz ID", "")}<button type="button" id="check-wallet">Tarix</button><section id="wallet"></section>${field("amount", "O‘zgarish (+/−)", "", 'type="number" required')}${field("reason", "Sabab", "", "required maxlength=180")}${submit()}</form></details>
 <details class="box"><summary>Ish jadvali · Asia/Tashkent</summary><form class="stack" id="calendar">
 ${select(
   "override",
   "Rejim",
   [
     ["off", "Umumiy sozlamalar"],
     ["auto", "Haftalik jadval"],
     ["closed", "Vaqtincha yopiq"],
     ["open", "Majburan ochiq"],
   ],
   c.override || "off",
 )}
 ${field("message", "Yopilish xabari", c.message, "maxlength=180")}
 <div id="week">${["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"].map((day, i) => shiftFields("<b>" + day + "</b>", c.week?.[i])).join("")}</div>
 <div id="special">${(c.special || []).map(holidayRow).join("")}</div><button type="button" id="add-day">+ Maxsus sana</button>${submit()}</form></details>`;
  const cost = $("#cost").elements;
  cost.id.onchange = () =>
    (cost.cost.value =
      variants.find((z) => z.id === +cost.id.value)?.unit_cost ?? "");
  cost.id.onchange();
  $("#add-day").onclick = () =>
    $("#special").insertAdjacentHTML("beforeend", holidayRow());
  root.onclick = (e) => {
    if (e.target.matches(".remove-day")) e.target.closest(".shift").remove();
  };
  $("#check-wallet").onclick = async () => {
    try {
      const w = await api(
        "admin/wallet/" + Number($("#adjust [name=id]").value),
      );
      $("#wallet").innerHTML =
        `<b>${money(w.balance)}</b>${w.history.map((x) => `<p>${esc(localStamp(x.at))} · ${esc(x.kind)} · ${money(x.amount)} · ${esc(x.reason)}</p>`).join("")}`;
    } catch (e) {
      failure(e);
    }
  };
  let request = 0;
  async function report() {
    const seq = ++request;
    const q = new URLSearchParams(new FormData($("#ledger-filter")));
    const target = $("#ledger");
    target.textContent = "Hisoblanmoqda…";
    const data = await api("admin/finance?" + q);
    if (!root.isConnected || seq !== request) return;
    $("#csv").href = "/api/admin/finance?csv=1&" + q;
    const peak = Math.max(1, ...data.rows.map((x) => x.revenue));
    target.innerHTML = data.rows.length
      ? data.rows
          .map(
            (
              x,
            ) => `<article class="box stack"><div class="between"><b>${x.period}</b><b>${money(x.revenue)}</b></div><meter min="0" max="${peak}" value="${x.revenue}" aria-label="Savdo"></meter>
 <small>Yakunlangan ${x.completed} · Bekor ${x.cancelled} · Qaytarildi ${money(x.refunds)} · Chegirma ${money(x.discount)} · Bonus ${money(x.bonus)}</small>
 <p>Tannarx ${money(x.cost)} · Xarajat ${money(x.expenses)}</p>
 <b>${x.missing ? "Taxminiy · " + x.missing + " qatorda tannarx yo‘q" : "Qayd etilgan"} · Yalpi foyda ${money(x.gross)} · Sof foyda ${money(x.net)}</b></article>`,
          )
          .join("")
      : '<p class="box">Bu davrda yozuv yo‘q</p>';
    target.insertAdjacentHTML(
      "beforeend",
      `<details class="box"><summary>Aksiyalar · savdo bo‘yicha</summary>${data.promos.map((p) => `<p>${p.period} · ${esc(p.code)} · ${money(p.revenue)} · Chegirma ${money(p.discount)} · Yakunlangan ${p.completed} · Bekor ${p.cancelled}</p>`).join("") || "Ma’lumot yo‘q"}</details>
 <details class="box"><summary>Xarajatlar · ${data.expenses.length}</summary>${data.expenses.map((x) => `<p>${x.day} · ${esc(x.category)} · ${money(x.amount)} · ${esc(x.note)}</p>`).join("")}</details>
 <details class="box"><summary>To‘liq qaytarish</summary><form id="refund" class="stack">${select(
   "id",
   "Buyurtma",
   data.sales.map((o) => [o.id, o.number + " · " + money(o.total)]),
   "",
 )}${field("reason", "Sabab", "", "required maxlength=200")}${submit("Qaytarishni qayd etish")}</form></details>`,
    );
  }
  root.onsubmit = async (e) => {
    e.stopPropagation();
    e.preventDefault();
    const f = e.target,
      v = Object.fromEntries(new FormData(f)),
      action = f.id;
    const button = e.submitter;
    if (button) button.disabled = true;
    try {
      if (action === "ledger-filter") return await report();
      const body = { action, ...v };
      for (const k of [
        "id",
        "amount",
        "minimum",
        "percent",
        "cap",
        "days",
        "cost",
      ])
        if (k in v) body[k] = v[k] === "" ? null : +v[k];
      if (action === "loyalty") body.enabled = !!v.enabled;
      if (action === "calendar") {
        const shifts = (scope) =>
          $$(scope + " .shift").map((row) =>
            Object.fromEntries(FormDataFromRow(row)),
          );
        function FormDataFromRow(row) {
          return $$("input", row).map((x) => [
            x.name,
            x.type === "checkbox" ? x.checked : x.value,
          ]);
        }
        body.week = shifts("#week");
        body.special = shifts("#special");
        delete body.start;
        delete body.end;
        delete body.day;
        delete body.closed;
      }
      if (action === "refund") {
        if (
          !body.id ||
          !(await ask("To‘liq qaytarish qayd etilsinmi?", "Tasdiqlash"))
        )
          return;
        await api("admin/orders/" + body.id, {
          status: "refund",
          reason: v.reason,
        });
      } else await api("admin/business", body);
      if (action === "cost") {
        await updateCatalog(true);
        await businessView();
      }
      if (action === "adjust") {
        $("#check-wallet").click();
        f.elements.amount.value = "";
      }
      if (action === "expense") f.reset();
      if (["refund", "expense"].includes(action)) await report();
      toast("Saqlandi");
    } catch (err) {
      failure(err);
    } finally {
      if (button) button.disabled = false;
    }
  };
  await report();
}
