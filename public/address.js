// Only parse coordinates inside supported URLs. Never fetch a pasted URL.
function pastedPoint(raw) {
  let text = raw.trim();
  if (/^https?:/i.test(text)) {
    try {
      const u = new URL(text);
      if (!/^(?:(?:www|maps)\.)?google\.(?:com|uz)$/.test(u.hostname)) return;
      const path = decodeURIComponent(u.pathname);
      const exact = path.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/);
      text = exact
        ? exact.slice(1).join(",")
        : u.searchParams.get("query") ||
          u.searchParams.get("q") ||
          u.searchParams.get("destination") ||
          u.searchParams.get("ll") ||
          path.match(/(?:@|\/place\/|\/search\/)(-?[\d.]+,\s*-?[\d.]+)/)?.[1] ||
          "";
    } catch {
      return;
    }
  }
  const m = text.match(/^(-?\d+(?:\.\d+)?)[,;\s]+(-?\d+(?:\.\d+)?)$/);
  if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180)
    return [+m[2], +m[1]];
}

window.showAddressEditor = function (submit = false) {
  orderFromMap = submit;
  const mapTotal = totals().total;
  editorFrom = dialog.open ? view : "";
  locationReturnToCart = editorFrom === "cart";
  clearMaps();
  editing = addressData();
  view = "location";
  const lat = Number(draft.lat ?? QaroqchiMaps.center[1]);
  const lng = Number(draft.lng ?? QaroqchiMaps.center[0]);
  sheet(
    `<div class="stack location-editor">
      <div class="row">${btn("location-back", icon("chevron-left"), "round", "Orqaga")}<h2>Yetkazish manzili</h2></div>
      <form id="place-form" class="place-form">${icon("search", 18)}<input id="place-search" maxlength="2000" autocomplete="off" aria-label="Ko‘cha yoki uy raqamini kiriting" placeholder="Ko‘cha yoki uy raqamini kiriting" enterkeyhint="search">${btn("clear-place", icon("x", 16), "plain", "Qidiruvni tozalash")}</form>
      <div id="place-list"></div>
      <div class="map-frame"><div id="location-map" class="map-editor"></div><i class="center-pin"></i>${btn("gps-location", icon("navigation", 16) + "Joylashuvimni aniqlash", "gps-action")}<div class="map-tools">
      ${btn("expand-map", icon("maximize", 18), "round", "Xaritani kengaytirish")}${btn("recenter", icon("locate-fixed", 18), "round", "Nuqtaga qaytish")}${btn("zoom-in", icon("plus", 18), "round", "Yaqinlashtirish")}${btn("zoom-out", icon("minus", 18), "round", "Uzoqlashtirish")}</div></div><small id="place-info" role="status"></small><div class="between"><small id="pin-readout"></small><a id="open-point" class="red" target="_blank" rel="noopener" hidden>Google Maps’da ochish</a></div>
      <button type="button" class="plain red" id="alternate-map" hidden>Boshqa xaritada tanlash</button>
      ${field("address", "Ko‘cha va uy", 250, 'autocomplete="street-address" placeholder="Manzil yoki koordinata"')}
      <details class="landmark"><summary>Xonadon, mo‘ljal yoki manzilni saqlash</summary>
      <div class="address-extra">${field("entrance", "Kirish yo‘lagi", 100)}${field("apartment", "Xonadon", 40, 'autocomplete="address-line2"')}${field("landmark", "Mo‘ljal", 160, 'autocomplete="off"')}</div>
      <div class="between"><label class="remember"><input type="checkbox" name="save_address"> Manzilni ${customerSession ? "profilimda" : "qurilmada"} saqlash</label>
      <select aria-label="Manzil turi" name="label"><option>Uy</option><option>Ish</option><option>Boshqa</option></select></div></details>
      <div class="sticky">${locationReturnToCart ? `<small>${esc(draft.name || "Mehmon")} · ${esc(draft.phone)} · ${money(totals().total)}</small>` : ""}
      ${btn("confirm-location", "Manzilni tasdiqlash", "sun full")}</div></div>`,
    locationReturnToCart ? "order-page map-dialog" : "map-dialog",
  );
  dialog.dataset.quote = String(mapTotal);
  const root = $("#location-map"),
    alternate = $("#alternate-map"),
    input = $("#place-search"),
    info = $("#place-info"),
    list = $("#place-list"),
    address = $("[name=address]", dialog);
  if (editingAddressId || editorFrom === "profile") {
    const save = $("[name=save_address]", dialog);
    save.checked = true;
    save.closest("details").open = true;
    const saved = customerSession?.addresses?.find(
      (a) => a.id === editingAddressId,
    );
    if (saved?.label) $("[name=label]", dialog).value = saved.label;
  }
  if (address.value.startsWith("Xaritadagi nuqta:")) address.value = "";
  let inheritedPoint = editing.lat != null;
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
    stopGPS();
    document.removeEventListener("visibilitychange", hideGPS);
    window.removeEventListener("pagehide", stopGPS);
    cancel();
    dialog.removeEventListener("cancel", escapeMap);
  };
  QaroqchiMaps.config().then((c) => {
    if (!root.isConnected) return;
    config = c;
    if (version || gpsRun) return;
    input.placeholder = c.search
      ? "Ko‘cha, uy yoki koordinata"
      : "Koordinata yoki Google Maps havolasi";
    message(
      !c.search
        ? "Xaritada uyingizni bosing yoki manzilni yozing."
        : c.simulation
          ? "«Sinov» yoki «Namuna» deb yozing."
          : "Beruniy va yaqin hududlar",
    );
  });
  function readout() {
    const link = $("#open-point");
    link.hidden = editing.lat == null;
    if (!link.hidden)
      link.href =
        "https://www.google.com/maps/search/?api=1&query=" +
        editing.lat +
        "," +
        editing.lng;
    $("#pin-readout").textContent =
      editing.lat == null
        ? ""
        : `Nuqta: ${editing.lat.toFixed(6)}, ${editing.lng.toFixed(6)}`;
  }
  async function choose(result, button) {
    stopGPS();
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
    inheritedPoint = false;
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
    if (
      !root.isConnected ||
      current !== version ||
      !cfg.search ||
      (cfg.googleKey && root.classList.contains("leaflet-container"))
    )
      return;
    request = new AbortController();
    try {
      const query =
        op === "reverse"
          ? { op, coords: coords() }
          : { op, q: input.value.trim() };
      const results =
        cfg.googleKey && !(op === "reverse" && cfg.reverseV4)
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
            : "Nuqta tanlandi. Manzil yozish ixtiyoriy.",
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
        message(
          op === "reverse"
            ? "Nuqta saqlandi. Ko‘cha va uyni qo‘lda yozishingiz mumkin."
            : "Qidiruv ishlamadi. Manzilni qo‘lda kiriting.",
        );
    }
  }
  function pin([x, y], gps = false) {
    if (!gps) stopGPS();
    cancel();
    inheritedPoint = false;
    editing.lat = y;
    editing.lng = x;
    readout();
    list.replaceChildren();
    input.value = "";
    if (!manual) {
      address.value = "";
      message("Nuqta tanlandi. Manzil yozish ixtiyoriy.");
      timer = setTimeout(() => lookup("reverse"), 340);
    } else message("Nuqta yangilandi. Yozilgan manzilni tekshiring.");
  }
  function paste(field) {
    const point = pastedPoint(field.value);
    if (!point) return false;
    field.value = "";
    if (field === address) manual = false;
    pin(point);
    locationMap.setCoordinates(point, 19);
    return true;
  }
  address.oninput = () => {
    stopGPS();
    cancel();
    if (paste(address)) return;
    if (inheritedPoint) {
      editing.lat = editing.lng = null;
      inheritedPoint = false;
      readout();
      message(
        "Yangi manzil uchun nuqtani belgilang yoki yozilgan manzilni tasdiqlang.",
      );
    }
    manual = !!address.value.trim();
    list.replaceChildren();
    input.value = "";
  };
  input.oninput = () => {
    stopGPS();
    cancel();
    if (paste(input)) return;
    if (/^https?:/i.test(input.value))
      message("Havolada koordinata topilmadi. Xaritadan nuqta tanlang.");
    list.replaceChildren();
    if (
      config?.search &&
      !/^https?:/i.test(input.value) &&
      input.value.trim().length >= 2
    )
      timer = setTimeout(() => lookup("suggest"), 300);
  };
  $("#place-form").onsubmit = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!paste(input) && input.value.trim()) {
      if (config?.search && !/^https?:/i.test(input.value)) lookup("forward");
      else message("Koordinata topilmadi. Masalan, 41.6912, 60.7425");
    }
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
      zoom: editing.lat == null ? 15 : 19,
      openFreeMap,
      onChange: pin,
      onMoving: (moving) => {
        const b = $('[data-act="confirm-location"]');
        if (b) b.disabled = moving;
      },
      onManual: () => {
        stopGPS();
        cancel();
      },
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
    expand.innerHTML = icon(on ? "minimize" : "maximize", 19);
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
    } else {
      e.preventDefault();
      window.qpBack();
    }
  }
  dialog.addEventListener("cancel", escapeMap);
  expand.onclick = expandMap;
  $('[data-act="recenter"]').onclick = () =>
    position
      ? (pin(position), locationMap.setCoordinates(position, 19))
      : locationMap.setCoordinates(coords());
  $('[data-act="zoom-in"]').onclick = () => locationMap.zoom(1);
  $('[data-act="zoom-out"]').onclick = () => locationMap.zoom(-1);
  let watch = null,
    deadline,
    gpsRun = 0;
  const gpsButton = $('[data-act="gps-location"]'),
    gpsLabel = gpsButton.innerHTML;
  function stopGPS() {
    gpsRun++;
    clearTimeout(deadline);
    if (watch != null) navigator.geolocation?.clearWatch?.(watch);
    watch = null;
    gpsButton.disabled = false;
    gpsButton.innerHTML = gpsLabel;
  }
  const hideGPS = () => {
    if (document.hidden) stopGPS();
  };
  document.addEventListener("visibilitychange", hideGPS);
  window.addEventListener("pagehide", stopGPS);
  gpsButton.onclick = () => {
    const geo = navigator.geolocation;
    if (!geo) return toast("GPS mavjud emas. Manzilni yozing.");
    stopGPS();
    cancel();
    const run = gpsRun;
    let best = Infinity;
    gpsButton.disabled = true;
    gpsButton.textContent = "Aniqlanmoqda…";
    const active = () => run === gpsRun && root.isConnected;
    const error = (err) => {
      if (!active()) return;
      stopGPS();
      if (best === Infinity)
        toast(
          (err.code === 1
            ? "Joylashuvga ruxsat berilmadi."
            : err.code === 3
              ? "GPS kutish vaqti tugadi."
              : "Joylashuv aniqlanmadi.") +
            " Manzilni yozing yoki xaritadan tanlang.",
        );
    };
    function update({ coords: c }) {
      if (!active() || c.accuracy >= best) return;
      best = c.accuracy;
      position = [c.longitude, c.latitude];
      locationMap.locate(position);
      locationMap.setCoordinates(position, 19);
      pin(position, true);
      $("#pin-readout").textContent += " · ±" + Math.ceil(best) + " m";
      if (best > 70) toast("GPS aniqligi past. Nuqtani xaritada tekshiring.");
      if (best <= 12 || !geo.watchPosition) stopGPS();
    }
    deadline = setTimeout(() => error({ code: 3 }), 16000);
    const opts = {
      enableHighAccuracy: true,
      maximumAge: 10000,
      timeout: 12000,
    };
    if (geo.watchPosition) {
      const id = geo.watchPosition(update, error, opts);
      if (active()) watch = id;
      else geo.clearWatch?.(id);
    } else geo.getCurrentPosition(update, error, opts);
  };
  if (editing.lat == null && !manual)
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((state) => {
        if (
          state.state === "granted" &&
          gpsRun === 0 &&
          root.isConnected &&
          !document.hidden
        )
          gpsButton.click();
      })
      .catch(() => {});
};
