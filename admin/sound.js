const tones = {
  signal: "Kuchli signal",
  pulse: "Tez impuls",
  bell: "Qo‘ng‘iroq",
  custom: "Shaxsiy MP3",
};
function alerts(render) {
  const interval = 3000,
    channel = (() => {
      try {
        return new BroadcastChannel("qp-admin");
      } catch {
        return { postMessage() {}, close() {} };
      }
    })(),
    clips = new Map(),
    loading = new Map();
  let ctx,
    gain,
    source,
    timer,
    locked = false,
    blocked = false,
    active = true,
    pending = [];
  let volume = read("volume", 100),
    mute = read("mute", false),
    tone = read("tone", "signal");
  const state = () => ({
    enabled: ctx?.state === "running",
    blocked,
    volume,
    mute,
    tone,
  });
  function update() {
    if (gain)
      gain.gain.setTargetAtTime(
        mute ? 0 : volume / 100,
        ctx.currentTime,
        0.008,
      );
    render(state());
  }
  function load(name) {
    if (!ctx || clips.has(name) || !Object.hasOwn(tones, name)) return;
    if (loading.has(name)) return loading.get(name);
    const task = fetch(
      name === "custom"
        ? "/audio/new-order.mp3"
        : "/admin/tones/" + name + ".wav",
    )
      .then((r) => (r.status === 200 ? r.arrayBuffer() : null))
      .then((buf) => buf && ctx.decodeAudioData(buf))
      .then((data) => {
        if (data) clips.set(name, data);
      })
      .catch(() => clips.delete(name))
      .finally(() => loading.delete(name));
    loading.set(name, task);
    return task;
  }
  function silence() {
    if (source) {
      const node = source;
      node.stop();
      source = null;
    }
  }
  function play() {
    const clip = clips.get(tone);
    const node = (source = clip
      ? ctx.createBufferSource()
      : ctx.createOscillator());
    if (clip) node.buffer = clip;
    else {
      node.frequency.value = 980;
      node.type = "triangle";
    }
    const env = ctx.createGain(),
      t = ctx.currentTime,
      length = clip ? Math.min(2.6, clip.duration) : 0.8;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(clip?.duration ? 1 : 0.8, t + 0.01);
    env.gain.setValueAtTime(
      clip?.duration ? 1 : 0.8,
      t + Math.max(0.01, length - 0.04),
    );
    env.gain.linearRampToValueAtTime(0, t + length);
    node.connect(env).connect(gain);
    node.onended = () => {
      if (source === node) source = null;
      node.disconnect();
      env.disconnect();
    };
    node.start();
    node.stop(t + length);
    return Math.ceil(length * 1000);
  }
  let leading = false,
    requested = false,
    release;
  const eligible = () =>
    active && pending.length && !mute && volume && state().enabled;
  function relinquish() {
    clearTimeout(timer);
    silence();
    if (release) {
      leading = false;
      release();
      release = null;
    }
  }
  // Keep the lock for the whole pending queue. Closing a tab transfers ownership.
  function elect() {
    if (requested || !eligible()) return;
    requested = true;
    navigator.locks
      .request("qp-alarm-owner", async () => {
        if (!eligible()) return;
        leading = true;
        await new Promise((done) => {
          release = done;
          ring();
        });
      })
      .catch(() => {
        blocked = true;
        update();
      })
      .finally(() => {
        requested = false;
        leading = false;
        if (eligible()) schedule(50);
      });
  }
  function schedule(ms) {
    clearTimeout(timer);
    if (active && pending.length && !mute && volume && state().enabled)
      timer = setTimeout(() => ring(), Math.max(10, ms));
  }
  async function ring(test = false) {
    if (
      !active ||
      mute ||
      !volume ||
      !state().enabled ||
      (!pending.length && !test)
    )
      return;
    if (navigator.locks && !test && !leading) {
      elect();
      return;
    }
    if (locked) {
      schedule(70);
      return;
    }
    locked = true;
    const trigger = () => {
      if (
        !active ||
        mute ||
        !volume ||
        !state().enabled ||
        (!pending.length && !test)
      )
        return;
      const last = read("alerts", {}),
        now = Date.now();
      const fresh = pending.some((id) => !last.ids?.includes(id));
      if (!test && !fresh) return;
      const due = Math.max(
        last.end || 0,
        test || fresh ? 0 : (last.time || 0) + interval,
      );
      if (now < due || source) {
        if (test) toast("Signal allaqachon yangramoqda");
        schedule(Math.max(60, due - now));
        return;
      }
      const end = now + play();
      save(
        "alerts",
        test
          ? { ...last, end }
          : {
              ids: [...new Set([...(last.ids || []), ...pending])].slice(-500),
              time: now,
              end,
            },
      );
      if (test) schedule(end - now);
    };
    try {
      if (navigator.locks)
        await navigator.locks.request("qp-notification", trigger);
      else trigger();
    } catch {
      blocked = true;
      update();
      schedule(interval);
    } finally {
      locked = false;
    }
  }
  async function enable(test = false) {
    try {
      if (!ctx) {
        ctx = new AudioContext();
        gain = ctx.createGain();
        gain.gain.value = 0;
        gain.connect(ctx.destination);
        ctx.onstatechange = () => {
          if (active) {
            blocked = ctx.state !== "running";
            update();
            if (!blocked) schedule(20);
            else relinquish();
          }
        };
        load(tone);
      }
      await Promise.race([
        ctx.resume(),
        new Promise((_, reject) => setTimeout(reject, 2000)),
      ]);
      if (!active) return;
      if (ctx.state !== "running") throw Error();
      blocked = false;
      if (!test) {
        mute = false;
        save("mute", false);
        if (!volume) {
          volume = 100;
          save("volume", volume);
        }
        channel.postMessage("preferences");
      }
      update();
      if (test && (mute || !volume))
        return toast("Ovozni yoqing va balandligini tekshiring");
      if (test) {
        await Promise.race([
          load(tone),
          new Promise((done) => setTimeout(done, 1000)),
        ]);
        if (!clips.has(tone))
          toast("Signal fayli yo‘q. Zaxira ovoz ishlatiladi");
      }
      ring(test);
    } catch {
      blocked = true;
      update();
    }
  }
  channel.onmessage = (e) => {
    if (e.data === "logout") signOut(false);
    if (e.data === "preferences") {
      volume = read("volume", 100);
      mute = read("mute", false);
      tone = read("tone", "signal");
      load(tone);
      update();
      if (!eligible()) relinquish();
      else schedule(10);
      if ($("#alarm")) $("#alarm").innerHTML = soundForm();
    }
  };
  return {
    state,
    enable,
    set(ids) {
      if (pending.join() === ids.join()) return;
      pending = ids;
      if (!pending.length) relinquish();
      else ring();
    },
    prefs(v, m, name = tone) {
      volume = Math.min(100, Math.max(0, Number(v) || 0));
      mute = m;
      if (Object.hasOwn(tones, name)) tone = name;
      save("tone", tone);
      save("volume", volume);
      save("mute", mute);
      load(tone);
      channel.postMessage("preferences");
      update();
      if (!eligible()) relinquish();
      else schedule(10);
    },
    stop(broadcast) {
      active = false;
      relinquish();
      if (broadcast) channel.postMessage("logout");
      channel.close();
      ctx?.close();
    },
  };
}
