/* One loader per provider. Map instances belong to their visible container. */
(function () {
  "use strict";
  const center = () => [r.restaurantLng, r.restaurantLat];
  let configPromise;
  const empty = () => ({ destroy() {} });
  const timeout = (promise, ms) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), ms);
      promise.then(resolve, reject).finally(() => clearTimeout(timer));
    });
  let sdkPromise;
  let googlePromise;
  let leafletPromise;

  function config() {
    return (configPromise ||= fetch("/api/map-config", { cache: "no-store" })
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
              center: { lat: center()[1], lng: center()[0] },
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
    let map,
      marker,
      gpsMarker,
      listener,
      watchdog,
      observer,
      controls,
      disposed = false;
    function destroy() {
      disposed = true;
      observer?.disconnect();
      controls?.remove();
      delete container.dataset.pin;
      clearTimeout(watchdog);
      window.removeEventListener("qp-google-denied", failed);
      listener?.remove();
      if (marker) marker.map = null;
      gpsMarker?.setMap(null);
      if (map) window.google?.maps?.event.clearInstanceListeners?.(map);
      map?.unbindAll();
    }
    function failed() {
      destroy();
      if (options.alive() && options.onFailure) return options.onFailure();
      if (options.alive())
        fallback(
          container,
          "Google Maps yuklanmadi. Manzilni qo‘lda kiriting.",
        );
    }
    try {
      const maps = await timeout(loadGoogle(), 4500);
      const { AdvancedMarkerElement } = options.editable
        ? {}
        : await timeout(maps.importLibrary("marker"), 7000);
      const cfg = await config();
      if (!options.alive()) return empty();
      container.replaceChildren();
      window.addEventListener("qp-google-denied", failed);
      map = new maps.Map(container, {
        mapId: options.editable ? undefined : cfg.googleMapId || undefined,
        renderingType: maps.RenderingType.RASTER,
        cameraControl: false,
        center: { lat: options.coords[1], lng: options.coords[0] },
        zoom: options.zoom || 15,
        mapTypeId: options.editable
          ? maps.MapTypeId.SATELLITE
          : maps.MapTypeId.ROADMAP,
        tilt: 0,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
        zoomControl: !options.editable,
        clickableIcons: false,
        gestureHandling: options.editable ? "greedy" : "cooperative",
      });
      watchdog = setTimeout(failed, 7500);
      maps.event.addListenerOnce(map, "tilesloaded", () => {
        clearTimeout(watchdog);
        if (options.alive()) container.dataset.googleTiles = "ready";
      });
      if (options.editable) {
        container.dataset.pin = "fixed";
        const frame = container.parentElement;

        controls = document.createElement("div");
        controls.className = "map-modes";
        const modes = [
          [maps.MapTypeId.SATELLITE, "Sputnik"],
          [maps.MapTypeId.ROADMAP, "Xarita"],
        ];
        for (const [id, label] of modes) {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = label;
          button.setAttribute(
            "aria-pressed",
            String(id === maps.MapTypeId.SATELLITE),
          );
          button.onclick = () => {
            map.setMapTypeId(id);
            for (const child of controls.children)
              child.setAttribute("aria-pressed", String(child === button));
          };
          controls.append(button);
        }
        frame.append(controls);
        let previous = map.getCenter(),
          moving = false,
          checked;
        observer = new ResizeObserver(() => {
          if (!disposed) maps.event.trigger(map, "resize");
        });
        observer.observe(container);
        const start = () => {
          if (!moving) {
            moving = true;
            options.onManual?.();
            frame.classList.add("moving");
            options.onMoving?.(true);
          }
        };
        map.addListener("dragstart", start);
        map.addListener("center_changed", () => {
          const c = map.getCenter();
          if (previous && !previous.equals(c)) start();
        });
        map.addListener("idle", () => {
          const c = map.getCenter();
          if (moving) {
            moving = false;
            frame.classList.remove("moving");
            options.onMoving?.(false);
            if (!previous.equals(c)) options.onChange([c.lng(), c.lat()]);
          }
          previous = c;
          if (
            map.getMapTypeId() === maps.MapTypeId.SATELLITE &&
            map.getZoom() >= 19 &&
            maps.MaxZoomService &&
            (!checked || !checked.equals(c))
          ) {
            checked = c;
            new maps.MaxZoomService().getMaxZoomAtLatLng(c, (result) => {
              if (
                !disposed &&
                c.equals(map.getCenter()) &&
                map.getMapTypeId() === maps.MapTypeId.SATELLITE &&
                result.status === "OK" &&
                result.zoom < map.getZoom()
              )
                map.setZoom(result.zoom);
            });
          }
        });
        listener = map.addListener("click", ({ latLng }) => {
          if (!latLng) return;
          options.onManual?.();
          map.setCenter(latLng);
          previous = map.getCenter();
          options.onChange([previous.lng(), previous.lat()]);
          moving = false;
          frame.classList.remove("moving");
          options.onMoving?.(false);
        });
        options.setPrevious = (next) => {
          previous = new maps.LatLng(next[1], next[0]);
        };
      } else
        marker = new AdvancedMarkerElement({
          map,
          position: map.getCenter(),
          title: options.restaurant ? "Qaroqchi Pizza" : "Yetkazish manzili",
        });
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
              radius: 1.4,
              fillColor: "#4285f4",
              fillOpacity: 0.7,
              strokeColor: "#fff",
              strokeWeight: 3,
              clickable: false,
            });
          else gpsMarker.setCenter(pos);
        },
        setCoordinates(next, z) {
          options.setPrevious?.(next);
          if (z) map.setZoom(z);
          if (marker) marker.position = { lat: next[1], lng: next[0] };
          map.setCenter({ lat: next[1], lng: next[0] });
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

  function leaflet() {
    if (window.L) return Promise.resolve(window.L);
    return (leafletPromise ||= new Promise((resolve, reject) => {
      const css = document.createElement("link"),
        script = document.createElement("script");
      css.rel = "stylesheet";
      css.href = "/assets/leaflet/leaflet.css";
      script.src = "/assets/leaflet/leaflet.js";
      script.onload = () => resolve(window.L);
      script.onerror = () => {
        leafletPromise = null;
        reject(Error("Leaflet"));
      };
      document.head.append(css, script);
    }));
  }
  async function openStreet(container, options) {
    let map, observer;
    try {
      if (options.simulation) return demoMap(container, options);
      if (options.offline) throw Error();
      const L = await timeout(leaflet(), 4000);
      if (!options.alive()) return empty();
      container.replaceChildren();
      map = L.map(container, {
        zoomControl: !options.editable,
        attributionControl: false,
        maxZoom: 21,
        minZoom: 3,
        zoomSnap: 1,
        zoomAnimation: false,
        keyboard: true,
        scrollWheelZoom: options.editable,
      }).setView([options.coords[1], options.coords[0]], options.zoom || 16);
      L.control.attribution({ prefix: false }).addTo(map);
      const tiles = L.tileLayer(
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          maxNativeZoom: 19,
          maxZoom: 21,
          keepBuffer: 1,
          updateWhenIdle: true,
          referrerPolicy: "strict-origin-when-cross-origin",
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
        },
      );
      const warning = document.createElement("small");
      warning.className = "tile-error";
      warning.hidden = true;
      warning.textContent =
        "Xarita yuklanmadi. GPS orqali tanlang yoki manzilni yozing.";
      container.append(warning);
      let loaded = false;
      tiles
        .on("loading", () => {
          loaded = false;
        })
        .on("tileload", () => {
          loaded = true;
          warning.hidden = true;
        })
        .on("load", () => (warning.hidden = loaded))
        .addTo(map);
      let gps;
      const move = (p, z) =>
        map.setView([p[1], p[0]], z ?? map.getZoom(), { animate: false });
      if (options.editable) {
        const choose = (p) => {
          const point = p.wrap();
          options.onChange([point.lng, point.lat]);
        };
        let dragging = false;
        map.on("dragstart", () => {
          dragging = true;
          options.onManual?.();
        });
        map.on("moveend", () => {
          if (dragging) {
            dragging = false;
            choose(map.getCenter());
          }
        });
        map.on("click", (e) => {
          options.onManual?.();
          move([e.latlng.lng, e.latlng.lat]);
          choose(e.latlng);
        });
        let mapStart = map.getCenter();
        map.on("zoomstart", () => {
          mapStart = map.getCenter();
          if (!programmatic) options.onManual?.();
        });
        map.on("zoomend", () => {
          if (
            !programmatic &&
            !dragging &&
            !map.getCenter().equals(mapStart, 1e-6)
          )
            choose(map.getCenter());
        });
        container.dataset.pin = "fixed";
      } else
        L.circleMarker(map.getCenter(), {
          radius: 9,
          color: "white",
          fillColor: "#df2929",
          fillOpacity: 1,
        }).addTo(map);
      let programmatic = false;
      observer = new ResizeObserver(() =>
        map.invalidateSize({ pan: true, animate: false }),
      );
      observer.observe(container);
      return {
        zoom(delta) {
          programmatic = true;
          map.setZoom(map.getZoom() + delta);
          programmatic = false;
        },
        resize() {
          map.invalidateSize();
        },
        locate([lng, lat]) {
          if (!gps)
            gps = L.circleMarker([lat, lng], {
              radius: 7,
              color: "white",
              weight: 3,
              fillOpacity: 1,
              fillColor: "#2776ef",
              interactive: false,
            }).addTo(map);
          else gps.setLatLng([lat, lng]);
        },
        setCoordinates(next, z) {
          programmatic = true;
          move(next, z);
          programmatic = false;
        },
        destroy() {
          observer.disconnect();
          map.remove();
          delete container.dataset.pin;
        },
      };
    } catch {
      observer?.disconnect();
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
    let coords = options.coords || center(),
      instance,
      requestedZoom,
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
      setCoordinates(next, z) {
        coords = next;
        requestedZoom = z ?? requestedZoom;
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
    async function init() {
      let map;
      try {
        const cfg = await timeout(config(), 5000).catch(() => ({}));
        if (!alive()) return;
        const street = async () => {
          if (!alive()) return;
          const local = await openStreet(container, {
            ...options,
            coords,
            editable,
            kind,
            alive,
            onChange: changed,
            simulation: cfg.simulation,
            offline: cfg.offline,
          });
          if (!alive()) return local.destroy();
          instance = local;
          local.setCoordinates?.(coords, requestedZoom);
          if (gps) local.locate?.(gps);
        };
        if (
          cfg.googleKey &&
          (cfg.googleMapId || editable) &&
          !options.openFreeMap
        ) {
          let failed = false;
          const google = await openGoogleMap(container, {
            ...options,
            coords,
            editable,
            kind,
            alive,
            onChange: changed,
            onFailure: () => {
              if (!failed) {
                failed = true;
                street();
              }
            },
          });
          if (failed) return;
          if (!alive()) return google.destroy();
          instance = google;
          instance.setCoordinates?.(coords, requestedZoom);
          if (gps) instance.locate?.(gps);
          return;
        }
        if (options.openFreeMap || (!cfg.key && !window.ymaps3))
          return street();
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
        instance = await openStreet(container, {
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
    prepare() {
      config();
      leaflet().catch(() => {});
    },
    get center() {
      return center();
    },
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
    navigation(lat, lng, provider = "google", origin) {
      const query = `${lat},${lng}`;
      return provider === "google"
        ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}${origin ? `&origin=${origin.restaurantLat},${origin.restaurantLng}&travelmode=driving` : ""}`
        : `https://yandex.com/maps/?rtext=~${encodeURIComponent(query)}&rtt=auto`;
    },
  };
})();
