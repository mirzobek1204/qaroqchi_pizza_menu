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
  let mapLibrePromise;

  function config() {
    return (configPromise ||= fetch("/api/map-config", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("map-config"))))
      .catch(() => ({ search: false, offline: true })));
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

  async function openGoogleMap(container, options) {
    let map, marker, gpsMarker, listener, watchdog;
    function destroy() {
      clearTimeout(watchdog);
      window.removeEventListener("qp-google-denied", failed);
      listener?.remove();
      if (marker) marker.map = null;
      gpsMarker?.setMap(null);
      map?.unbindAll();
    }
    function failed() {
      destroy();
      if (options.alive())
        fallback(
          container,
          "Google Maps yuklanmadi. Manzilni qo‘lda kiriting.",
        );
    }
    try {
      const maps = await timeout(loadGoogle(), 9000);
      const { AdvancedMarkerElement } = await timeout(
        maps.importLibrary("marker"),
        7000,
      );
      const cfg = await config();
      if (!options.alive()) return empty();
      container.replaceChildren();
      window.addEventListener("qp-google-denied", failed);
      map = new maps.Map(container, {
        mapId: cfg.googleMapId || "DEMO_MAP_ID",
        renderingType: maps.RenderingType.RASTER,
        cameraControl: false,
        center: { lat: options.coords[1], lng: options.coords[0] },
        zoom: options.zoom || 15,
        mapTypeControl: !!options.editable,
        streetViewControl: false,
        fullscreenControl: false,
        zoomControl: !options.editable,
        clickableIcons: false,
        gestureHandling: options.editable ? "greedy" : "cooperative",
      });
      watchdog = setTimeout(failed, 15000);
      maps.event.addListenerOnce(map, "tilesloaded", () => {
        clearTimeout(watchdog);
        if (options.alive()) container.dataset.googleTiles = "ready";
      });
      marker = new AdvancedMarkerElement({
        map,
        position: { lat: options.coords[1], lng: options.coords[0] },
        gmpDraggable: options.editable,
        title: options.restaurant ? "Qaroqchi Pizza" : "Yetkazish manzili",
      });
      const changed = () => {
        const pos = marker.position;
        if (pos)
          options.onChange?.([
            typeof pos.lng === "function" ? pos.lng() : pos.lng,
            typeof pos.lat === "function" ? pos.lat() : pos.lat,
          ]);
      };
      if (options.editable) {
        marker.addListener("dragend", changed);
        listener = map.addListener("click", (event) => {
          if (!event.latLng) return;
          marker.position = event.latLng;
          changed();
        });
      }
      return {
        zoom(delta) {
          map.setZoom(Math.max(3, Math.min(20, map.getZoom() + delta)));
        },
        resize() {
          maps.event.trigger(map, "resize");
        },
        locate(next) {
          const pos = { lat: next[1], lng: next[0] };
          if (!gpsMarker)
            gpsMarker = new maps.Circle({
              map,
              center: pos,
              radius: 14,
              fillColor: "#4285f4",
              fillOpacity: 0.9,
              strokeColor: "#fff",
              strokeWeight: 3,
              clickable: false,
            });
          else gpsMarker.setCenter(pos);
        },
        setCoordinates(next) {
          marker.position = { lat: next[1], lng: next[0] };
          map.panTo({ lat: next[1], lng: next[0] });
        },
        destroy,
      };
    } catch {
      failed();
      return empty();
    }
  }

  function fallback(container, message) {
    delete container.dataset.googleTiles;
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
      const cfg = await config();
      if (!options.alive()) return empty();
      if (!window.maplibregl && (cfg.simulation || cfg.offline)) {
        if (cfg.simulation && cfg.search) return demoMap(container, options);
        throw Error();
      }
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
      let gps;
      return {
        map,
        zoom(delta) {
          map.zoomTo(map.getZoom() + delta, { duration: 0 });
        },
        resize() {
          map.resize();
        },
        locate(coords) {
          if (!gps)
            gps = new lib.Marker({ element: markerElement("gps") })
              .setLngLat(coords)
              .addTo(map);
          else gps.setLngLat(coords);
        },
        setCoordinates(next) {
          marker.setLngLat(next);
          map.flyTo({
            center: next,
            duration: matchMedia("(prefers-reduced-motion:reduce)").matches
              ? 0
              : 300,
          });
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
      locate(next) {
        gps = next;
        instance?.locate?.(next);
      },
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
        const cfg = await config();
        if (!alive()) return;
        if (cfg.googleKey && !options.openFreeMap) {
          const initial = coords;
          instance = await openGoogleMap(container, {
            ...options,
            coords,
            editable,
            kind,
            alive,
            onChange: changed,
          });
          if (!alive()) return instance.destroy();
          if (initial !== coords) instance.setCoordinates?.(coords);
          if (gps) instance.locate?.(gps);
          return;
        }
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
