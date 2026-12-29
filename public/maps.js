/* One loader per provider. Map instances belong to their visible container. */
(function () {
  "use strict";
  const BERUNIY = [60.739171875, 41.6900375];
  let configPromise;
  const empty = () => ({ destroy() {} });
  const timeout = (promise, ms) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), ms);
      promise.then(resolve, reject).finally(() => clearTimeout(timer));
    });
  let sdkPromise;
  let googlePromise;

  function config() {
    return (configPromise ||= timeout(
      fetch("/api/map-config", { cache: "no-store" }),
      1200,
    )
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("map-config"))))
      .catch(() => {
        configPromise = null;
        return { search: false };
      }));
  }

  function loadSdk() {
    if (window.ymaps3?.ready)
      return Promise.resolve(window.ymaps3.ready).then(() => window.ymaps3);
    return (sdkPromise ||= config().then(
      ({ key }) =>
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

  let googleDenied = false;
  function loadGoogle() {
    if (googleDenied)
      return Promise.reject(Error("Google Maps authentication failed"));
    if (window.google?.maps?.Map) return Promise.resolve(window.google.maps);
    return (googlePromise ||= config().then(
      ({ googleKey }) =>
        new Promise((resolve, reject) => {
          if (!googleKey)
            return reject(Error("Google Maps key is not configured"));
          const script = document.createElement("script");
          window.gm_authFailure = () => {
            googleDenied = true;
            reject(Error("Google Maps authentication failed"));
            window.dispatchEvent(new Event("qp-google-denied"));
          };
          window.qpMapsReady = () => resolve(window.google.maps);
          script.dataset.qaroqchiGoogle = "1";
          script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(googleKey)}&loading=async&callback=qpMapsReady&v=weekly`;
          script.async = true;
          script.onerror = () => {
            script.remove();
            googlePromise = null;
            reject(Error("Google Maps network error"));
          };
          document.head.append(script);
        }),
    ));
  }
  // Predictions and details share a session only inside the current editor.
  function googleSearch() {
    let session;
    return async ({ op, q, coords }) => {
      const maps = await loadGoogle();
      if (op !== "reverse") {
        const { AutocompleteSuggestion, AutocompleteSessionToken } =
          await maps.importLibrary("places");
        session ||= new AutocompleteSessionToken();
        const { suggestions } =
          await AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: q,
            sessionToken: session,
            includedRegionCodes: ["uz"],
            locationBias: {
              center: { lat: BERUNIY[1], lng: BERUNIY[0] },
              radius: 25000,
            },
          });
        return suggestions
          .filter((s) => s.placePrediction)
          .map(({ placePrediction: p }) => ({
            street: p.mainText?.text || p.text.text,
            city: p.secondaryText?.text,
            async resolve() {
              const place = p.toPlace();
              session = undefined;
              await place.fetchFields({
                fields: ["location", "formattedAddress"],
              });
              return {
                coords: [place.location.lng(), place.location.lat()],
                street: place.formattedAddress || p.text.text,
              };
            },
          }));
      }
      const { Geocoder } = await maps.importLibrary("geocoding");
      const { results } = await new Geocoder().geocode({
        location: { lng: coords[0], lat: coords[1] },
      });
      return results.slice(0, 1).map((item) => ({
        street: item.formatted_address,
        coords: [item.geometry.location.lng(), item.geometry.location.lat()],
      }));
    };
  }

  // Leaflet and its styles ship with this build. Only visible tiles are requested.
  let leaflet;
  function lightSdk() {
    if (window.L?.map) return Promise.resolve(window.L);
    if (leaflet) return leaflet;
    const load = (tag, url) =>
      new Promise((resolve, reject) => {
        const el = document.createElement(tag);
        if (tag === "link") {
          el.rel = "stylesheet";
          el.href = url;
        } else el.src = url;
        el.onload = resolve;
        el.onerror = () => {
          el.remove();
          reject(Error("Map library unavailable"));
        };
        document.head.append(el);
      });
    leaflet = Promise.all([
      load("link", "/assets/leaflet.css"),
      load("script", "/assets/leaflet.js"),
    ])
      .then(() => window.L)
      .catch((e) => {
        leaflet = null;
        throw e;
      });
    return leaflet;
  }
  async function streetMap(container, o) {
    const L = await lightSdk();
    if (!o.alive()) return empty();
    const xy = ([lng, lat]) => [lat, lng];
    const plane = document.createElement("div");
    plane.className = "street-plane";
    container.replaceChildren(plane);
    const m = L.map(plane, {
      zoomControl: false,
      scrollWheelZoom: o.editable,
      dragging: o.editable,
      touchZoom: o.editable,
      doubleClickZoom: false,
      boxZoom: false,
      zoomAnimation: false,
      fadeAnimation: false,
      keyboard: o.editable,
      minZoom: 3,
      maxZoom: 21,
      worldCopyJump: true,
      inertia: false,
    }).setView(xy(o.coords), o.zoom || 15);
    m.attributionControl.setPrefix(false);
    const tiles = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        maxNativeZoom: 19,
        maxZoom: 21,
        keepBuffer: 1,
        updateWhenIdle: true,
        attribution:
          '&copy; <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      },
    );
    const notice = document.createElement("span");
    notice.className = "street-notice";
    notice.textContent = "Xarita yuklanmoqda…";
    container.append(notice);
    const slow = () => {
      if (!notice.hidden)
        notice.textContent =
          "Xarita sekin yuklanyapti. GPS yoki manzilni kiriting.";
    };
    let timer = setTimeout(slow, 4500);
    tiles.on("tileload", () => {
      notice.hidden = true;
      clearTimeout(timer);
      container.dataset.tiles = "ready";
    });
    tiles.on("load", slow).addTo(m);
    const pin = markerElement(o.kind);
    pin.classList.add("center-pin");
    container.append(pin);
    let gps, circle;
    const change = () => {
      const pt = m.getCenter().wrap();
      o.onChange?.([pt.lng, pt.lat]);
    };
    if (o.editable) {
      m.on("dragstart", () => {
        pin.classList.add("moving");
        o.onPan?.();
      });
      m.on("dragend", () => {
        pin.classList.remove("moving");
        change();
      });
      m.on("click", (e) => {
        m.panTo(e.latlng, { animate: false });
        change();
      });
      m.on("keydown", (e) => {
        if (e.originalEvent.key.startsWith("Arrow")) change();
      });
    }
    return {
      zoom(delta) {
        m.setZoom(m.getZoom() + delta, { animate: false });
      },
      resize() {
        m.invalidateSize({ animate: false });
      },
      setCoordinates(next, zoom) {
        m.setView(xy(next), zoom || m.getZoom(), { animate: false });
      },
      locate(next, accuracy) {
        const ll = xy(next);
        if (!gps) {
          circle = L.circle(ll, {
            interactive: false,
            weight: 1,
            color: "#1975db",
            fillOpacity: 0.1,
          }).addTo(m);
          gps = L.circleMarker(ll, {
            interactive: false,
            radius: 6,
            weight: 3,
            color: "#fff",
            fillColor: "#1975db",
            fillOpacity: 1,
          }).addTo(m);
        }
        gps.setLatLng(ll);
        circle.setLatLng(ll).setRadius(Math.min(accuracy || 15, 2000));
      },
      destroy() {
        clearTimeout(timer);
        m.remove();
        container.replaceChildren();
      },
    };
  }

  async function openGoogleMap(container, o, fail) {
    const maps = await timeout(loadGoogle(), 4500);
    const cfg = await config();
    if (!o.alive()) return empty();
    if (googleDenied) throw Error("Google Maps unavailable");
    const ll = ([lng, lat]) => ({ lng, lat });
    const plane = document.createElement("div");
    plane.className = "street-plane";
    const pin = markerElement(o.kind);
    pin.classList.add("center-pin");
    container.replaceChildren(plane, pin);
    const map = new maps.Map(plane, {
      ...(cfg.googleMapId ? { mapId: cfg.googleMapId } : {}),
      center: ll(o.coords),
      zoom: o.zoom || 15,
      mapTypeId: o.editable ? "hybrid" : "roadmap",
      tilt: 0,
      disableDefaultUI: true,
      clickableIcons: false,
      gestureHandling: o.editable ? "greedy" : "none",
      keyboardShortcuts: false,
      disableDoubleClickZoom: true,
    });
    let dot, ring, toggle;
    const timer = setTimeout(fail, 7000);
    window.addEventListener("qp-google-denied", fail);
    maps.event.addListenerOnce(map, "tilesloaded", () => {
      clearTimeout(timer);
      container.dataset.googleTiles = "ready";
    });
    if (o.editable) {
      toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "street-type";
      toggle.textContent = "Ko‘chalar";
      toggle.onclick = () => {
        const street = map.getMapTypeId() === "hybrid";
        map.setMapTypeId(street ? "roadmap" : "hybrid");
        toggle.textContent = street ? "Sun’iy yo‘ldosh" : "Ko‘chalar";
      };
      container.append(toggle);
      map.addListener("dragstart", () => {
        pin.classList.add("moving");
        o.onPan?.();
      });
      map.addListener("dragend", () => {
        pin.classList.remove("moving");
        const pt = map.getCenter();
        o.onChange([pt.lng(), pt.lat()]);
      });
      map.addListener("click", (e) => {
        if (!e.latLng) return;
        map.setCenter(e.latLng);
        o.onChange([e.latLng.lng(), e.latLng.lat()]);
      });
    }
    return {
      zoom(delta) {
        map.setZoom(Math.min(21, Math.max(3, map.getZoom() + delta)));
      },
      resize() {
        maps.event.trigger(map, "resize");
      },
      locate(next, accuracy) {
        const center = ll(next);
        if (!dot) {
          ring = new maps.Circle({
            map,
            center,
            clickable: false,
            fillColor: "#2879ff",
            fillOpacity: 0.12,
            strokeWeight: 1,
            strokeColor: "#2879ff",
          });
          dot = new maps.Circle({
            map,
            center,
            clickable: false,
            radius: 2,
            fillColor: "#2879ff",
            fillOpacity: 1,
            strokeColor: "#fff",
            strokeWeight: 2,
          });
        }
        dot.setCenter(center);
        ring.setCenter(center);
        ring.setRadius(Math.min(accuracy || 15, 2000));
      },
      setCoordinates(next, z) {
        if (z) map.setZoom(z);
        map.setCenter(ll(next));
      },
      destroy() {
        clearTimeout(timer);
        window.removeEventListener("qp-google-denied", fail);
        dot?.setMap(null);
        ring?.setMap(null);
        maps.event.clearInstanceListeners(map);
        map.unbindAll();
        container.replaceChildren();
      },
    };
  }

  function fallback(container) {
    container.innerHTML =
      '<div class="map-fallback"><b>Xarita ochilmadi</b><small>GPS orqali tanlang yoki manzilni yozing.</small></div>';
  }
  // Offline interaction fixture. No map tiles, street data or network requests.
  function demoMap(root, options) {
    let center = options.coords,
      point = center,
      scale = 45000,
      position;
    const area = document.createElement("div");
    area.className = "simulation";
    area.innerHTML = "<small>Sinov xaritasi · shartli chizma</small>";
    root.replaceChildren(area);
    const pin = markerElement(options.kind),
      gps = markerElement("gps");
    area.append(gps, pin);
    function place(el, [lon, lat]) {
      el.style.left = "calc(50% + " + (lon - center[0]) * scale + "px)";
      el.style.top = "calc(50% + " + (center[1] - lat) * scale + "px)";
    }
    function draw() {
      area.style.backgroundSize = scale / 500 + "px " + scale / 680 + "px";
      area.style.backgroundPosition =
        -center[0] * scale + "px " + center[1] * scale + "px";
      gps.hidden = !position;
      if (position) place(gps, position);
      place(pin, point);
    }
    if (options.editable) {
      const move = (e) => {
        const rect = area.getBoundingClientRect();
        const x = Math.min(rect.width, Math.max(0, e.clientX - rect.left)),
          y = Math.min(rect.height, Math.max(0, e.clientY - rect.top));
        point = [
          center[0] + (x - rect.width / 2) / scale,
          center[1] - (y - rect.height / 2) / scale,
        ];
        draw();
      };
      area.onpointerdown = (e) => area.setPointerCapture(e.pointerId);
      area.onpointermove = (e) => {
        if (area.hasPointerCapture(e.pointerId)) move(e);
      };
      area.onpointerup = (e) => {
        move(e);
        options.onChange(point);
      };
    }
    draw();
    return {
      destroy() {
        area.remove();
      },
      setCoordinates(next) {
        center = point = next;
        draw();
      },
      locate(next) {
        position = next;
        draw();
      },
      zoom(delta) {
        scale = Math.min(180000, Math.max(11250, scale * 2 ** delta));
        draw();
      },
    };
  }
  function markerElement(kind) {
    const el = document.createElement("div");
    el.className = `qp-marker ${kind || "delivery"}`;
    el.innerHTML = kind === "gps" ? "" : "<span></span>";
    return el;
  }

  function mount(container, options = {}) {
    if (!container) return empty();
    const editable = !!options.editable;
    const kind = options.restaurant ? "restaurant" : "delivery";
    let coords = options.coords || BERUNIY,
      instance,
      zoom = options.zoom,
      accuracy,
      gps,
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
      zoom(delta) {
        instance?.zoom?.(delta);
      },
      resize() {
        instance?.resize?.();
      },
      locate(next, radius) {
        gps = next;
        accuracy = radius;
        instance?.locate?.(next, radius);
      },
      setCoordinates(next, z) {
        coords = next;
        if (z) zoom = z;
        instance?.setCoordinates?.(next, z);
      },
      destroy() {
        disposed = true;
        instance?.destroy();
        instance = null;
      },
    };
    container.classList.add("map-shell");
    container.innerHTML = '<div class="map-loading">Xarita yuklanmoqda…</div>';
    const settings = () => ({
      ...options,
      coords,
      zoom,
      editable,
      kind,
      alive,
      onChange: changed,
    });
    let switching = false;
    async function streets() {
      if (!alive() || switching) return;
      switching = true;
      instance?.destroy();
      instance = null;
      container.innerHTML =
        '<div class="map-loading">Xarita yuklanmoqda…</div>';
      try {
        const initial = coords;
        instance = await streetMap(container, settings());
        if (!alive()) return instance.destroy();
        if (initial !== coords) instance.setCoordinates?.(coords, zoom);
        if (gps) instance.locate?.(gps, accuracy);
      } catch {
        if (alive()) fallback(container);
      }
    }
    async function init() {
      let map;
      try {
        const cfg = await config();
        if (!alive()) return;
        if (cfg.simulation) {
          instance = demoMap(container, settings());
          if (gps) instance.locate(gps);
          return;
        }
        if (cfg.offline && !window.ymaps3?.ready && !cfg.key && !cfg.googleKey)
          return fallback(container);
        if (cfg.googleKey && !googleDenied && !options.openFreeMap) {
          const initial = coords;
          instance = await openGoogleMap(container, settings(), streets);
          if (!alive()) return instance.destroy();
          if (initial !== coords) instance.setCoordinates?.(coords, zoom);
          if (gps) instance.locate?.(gps, accuracy);
          return;
        }
        if (options.openFreeMap || (!cfg.key && !window.ymaps3?.ready))
          return streets();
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
        let position;
        instance = {
          zoom(delta) {
            map.setLocation({
              zoom: Math.max(2, Math.min(20, map.zoom + delta)),
              duration: 0,
            });
          },
          locate(coords) {
            if (!position) {
              position = new api.YMapMarker(
                { coordinates: coords },
                markerElement("gps"),
              );
              map.addChild(position);
            } else position.update({ coordinates: coords });
          },
          setCoordinates(next) {
            marker.update({ coordinates: next });
            map.setLocation({
              center: next,
              duration: matchMedia("(prefers-reduced-motion:reduce)").matches
                ? 0
                : 300,
            });
          },
          destroy() {
            map.destroy();
          },
        };
      } catch {
        map?.destroy?.();
        if (!alive()) return;
        return streets();
      }
      if (alive() && gps) instance.locate?.(gps);
    }
    init().catch(() => {
      if (alive()) fallback(container);
    });
    return handle;
  }

  window.QaroqchiMaps = {
    center: BERUNIY,
    mount,
    config,
    warm() {
      // Fetch only local code in parallel with provider settings, never tiles.
      void config();
      lightSdk().catch(() => {});
    },
    async lookup(request, signal) {
      const response = await fetch("/api/places", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
        signal,
      });
      if (!response.ok) throw Error("Search unavailable");
      return response.json();
    },
    googleSearch,
    fallback,
    navigation(lat, lng, provider = "yandex") {
      const query = `${lat},${lng}`;
      return provider === "google"
        ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`
        : `https://yandex.com/maps/?rtext=~${encodeURIComponent(query)}&rtt=auto`;
    },
  };
})();
