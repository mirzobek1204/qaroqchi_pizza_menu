/* One loader per provider. Map instances belong to their visible container. */
(function () {
  "use strict";
  const RESTAURANT = [60.739171875, 41.6900375];
  let configPromise;
  const empty = () => ({ destroy() {} });
  const timeout = (promise, ms) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), ms);
      promise.then(resolve, reject).finally(() => clearTimeout(timer));
    });
  let sdkPromise;
  let mapLibrePromise;

  function config() {
    return (configPromise ||= fetch("/api/map-config", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("map-config"))))
      .then((x) => x.key || ""));
  }

  function loadSdk() {
    if (window.ymaps3?.ready)
      return Promise.resolve(window.ymaps3.ready).then(() => window.ymaps3);
    return (sdkPromise ||= config().then(
      (key) =>
        new Promise((resolve, reject) => {
          if (!key)
            return reject(new Error("Yandex Maps key is not configured"));
          const existing = document.querySelector(
            "script[data-qaroqchi-yandex]",
          );
          if (existing) {
            existing.addEventListener("load", () => resolve(window.ymaps3));
            existing.addEventListener("error", () =>
              reject(new Error("Yandex Maps failed to load")),
            );
            return;
          }
          const script = document.createElement("script");
          script.dataset.qaroqchiYandex = "1";
          script.src = `https://api-maps.yandex.ru/v3/?apikey=${encodeURIComponent(key)}&lang=uz_UZ`;
          script.async = true;
          script.onload = () =>
            window.ymaps3?.ready
              ? window.ymaps3.ready.then(() => resolve(window.ymaps3), reject)
              : reject(new Error("Yandex Maps API is unavailable"));
          script.onerror = () => reject(new Error("Yandex Maps network error"));
          document.head.append(script);
        }),
    ));
  }

  function fallback(container, message) {
    container.innerHTML = `<div class="map-fallback"><span>🗺️</span><b>Xarita vaqtincha mavjud emas</b><small>${message || "Manzilni matn orqali kiriting yoki navigatsiyani oching."}</small></div>`;
  }

  function loadMapLibre() {
    if (window.maplibregl) return Promise.resolve(window.maplibregl);
    return (mapLibrePromise ||= new Promise((resolve, reject) => {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css";
      document.head.append(css);
      const script = document.createElement("script");
      script.src = "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js";
      script.async = true;
      script.onload = () =>
        window.maplibregl
          ? resolve(window.maplibregl)
          : reject(new Error("MapLibre unavailable"));
      script.onerror = () => reject(new Error("MapLibre network error"));
      document.head.append(script);
    }));
  }
  async function openFreeMapFallback(container, options) {
    let map;
    try {
      const lib = await timeout(loadMapLibre(), 5500);
      if (!options.alive()) return empty();
      const coords = options.coords;
      container.replaceChildren();
      map = new lib.Map({
        container,
        style: "https://tiles.openfreemap.org/styles/bright",
        center: coords,
        zoom: options.zoom || 14,
        attributionControl: true,
        locale: {
          "AttributionControl.ToggleAttribution": "Xarita manbalari",
          "Map.Title": "Xarita",
        },
      });
      const marker = new lib.Marker({
        draggable: options.editable,
        element: markerElement(options.kind),
        anchor: "bottom",
      })
        .setLngLat(coords)
        .addTo(map);
      const set = (next) => {
        marker.setLngLat(next);
        options.onChange?.(next);
      };
      if (options.editable) {
        marker.on("dragend", () => {
          const { lng, lat } = marker.getLngLat();
          set([lng, lat]);
        });
        map.on("click", ({ lngLat }) => set([lngLat.lng, lngLat.lat]));
      }
      await timeout(
        new Promise((resolve, reject) => {
          map.once("load", resolve);
          map.once("error", reject);
        }),
        8500,
      );
      return {
        map,
        setCoordinates(next) {
          marker.setLngLat(next);
          map.flyTo({ center: next, duration: 350 });
        },
        destroy() {
          map.remove();
        },
      };
    } catch {
      map?.remove();
      if (options.alive())
        fallback(container, "Manzilni yozing yoki GPS orqali nuqta tanlang.");
      return empty();
    }
  }

  function markerElement(kind) {
    const el = document.createElement("div");
    el.className = `qp-marker ${kind || "delivery"}`;
    el.innerHTML = `<span>${kind === "restaurant" ? "🍕" : "📍"}</span>`;
    return el;
  }

  function mount(container, options = {}) {
    if (!container) return empty();
    const editable = !!options.editable;
    const kind = options.restaurant ? "restaurant" : "delivery";
    let coords = options.coords || RESTAURANT,
      instance,
      disposed = false;
    const alive = () => !disposed && container.isConnected;
    const changed = (next) => {
      if (
        !alive() ||
        !editable ||
        !Array.isArray(next) ||
        !next.every(Number.isFinite)
      )
        return;
      coords = [...next];
      options.onChange?.(coords);
    };
    const handle = {
      setCoordinates(next) {
        coords = next;
        instance?.setCoordinates?.(next);
      },
      destroy() {
        disposed = true;
        instance?.destroy();
        instance = null;
      },
    };
    container.classList.add("map-shell");
    container.innerHTML = '<div class="map-loading">Xarita yuklanmoqda…</div>';
    async function init() {
      let map;
      try {
        if (options.openFreeMap) throw Error("OpenFreeMap");
        const api = await timeout(loadSdk(), 5000);
        if (!alive()) return;
        container.replaceChildren();
        map = new api.YMap(container, {
          // Raster tiles work without unsafe-eval or data: workers.
          mode: "raster",
          location: { center: coords, zoom: options.zoom || 15 },
          showScaleInCopyrights: true,
        });
        map.addChild(new api.YMapDefaultSchemeLayer());
        map.addChild(new api.YMapDefaultFeaturesLayer());
        const marker = new api.YMapMarker(
          {
            coordinates: coords,
            draggable: editable,
            mapFollowsOnDrag: true,
            onDragMove: changed,
            onDragEnd: changed,
          },
          markerElement(kind),
        );
        map.addChild(marker);
        if (editable && api.YMapListener)
          map.addChild(
            new api.YMapListener({
              layer: "any",
              onClick: (_, event) => {
                if (event?.coordinates) {
                  marker.update({ coordinates: event.coordinates });
                  changed(event.coordinates);
                }
              },
            }),
          );
        options.onYandex?.();
        instance = {
          setCoordinates(next) {
            marker.update({ coordinates: next });
            map.setLocation({ center: next, duration: 350 });
          },
          destroy() {
            map.destroy();
          },
        };
      } catch {
        map?.destroy?.();
        if (!alive()) return;
        instance = await openFreeMapFallback(container, {
          ...options,
          coords,
          editable,
          kind,
          alive,
          onChange: changed,
        });
        if (!alive()) instance.destroy();
        else instance.setCoordinates?.(coords);
      }
    }
    init().catch(() => {
      if (alive()) fallback(container);
    });
    return handle;
  }

  window.QaroqchiMaps = {
    restaurant: RESTAURANT,
    mount,
    fallback,
    navigation(lat = RESTAURANT[1], lng = RESTAURANT[0], provider = "yandex") {
      const query = `${lat},${lng}`;
      return provider === "google"
        ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`
        : `https://yandex.com/maps/?rtext=~${encodeURIComponent(query)}&rtt=auto`;
    },
  };
})();
