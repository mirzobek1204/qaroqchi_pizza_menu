// Each tab unlocks its own AudioContext. Only the tab holding the origin lock may start a sound.
function alerts(render) {
  let ctx,
    gain,
    clip,
    timer,
    locked = false,
    playing = false,
    blocked = false,
    active = true,
    until = 0;
  let pending = [],
    volume = read("volume", 80),
    mute = read("mute", false),
    fresh = 0;
  const channel = new BroadcastChannel("qp-admin");
  const state = () => ({
    enabled: ctx?.state === "running",
    blocked,
    volume,
    mute,
  });
  const update = () => {
    if (gain) gain.gain.value = mute ? 0 : volume / 100;
    render(state());
  };
  function emit() {
    const t = ctx.currentTime;
    if (clip) {
      const src = ctx.createBufferSource();
      src.buffer = clip;
      src.connect(gain);
      src.start();
      return clip.duration;
    }
    for (const [i, hz] of [740, 988].entries()) {
      const osc = ctx.createOscillator(),
        env = ctx.createGain(),
        start = t + i * 0.27;
      osc.frequency.value = hz;
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(0.38, start + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.48);
      osc.connect(env).connect(gain);
      osc.start(start);
      osc.stop(start + 0.5);
    }
    return 0.8;
  }
  async function ring(test = false) {
    if (!active || mute || !volume || locked || playing || !state().enabled)
      return;
    if (
      !test &&
      (!pending.length || Date.now() - fresh > 24000 || Date.now() < until)
    )
      return;
    locked = true;
    try {
      await navigator.locks.request(
        "qp-notification",
        { ifAvailable: true },
        async (lock) => {
          if (!lock || !active || mute || !state().enabled) return;
          const last = read("alerts", {}),
            now = Date.now();
          if (last.end > now) return;
          if (
            !test &&
            !pending.some(
              (id) => !last.ids?.includes(id) || now - last.time >= 15000,
            )
          ) {
            until = last.time + 15000;
            return;
          }
          if (!test && (!pending.length || now - fresh > 24000)) return;
          const duration = emit();
          const end = now + duration * 1000;
          save(
            "alerts",
            test ? { ...last, end } : { ids: pending, time: now, end },
          );
          if (!test) until = now + 15000;
          playing = true;
          await new Promise((resolve) => setTimeout(resolve, duration * 1000));
          playing = false;
        },
      );
    } catch {
      blocked = true;
      update();
    } finally {
      locked = false;
    }
  }
  async function enable(test = false) {
    try {
      if (!ctx) {
        ctx = new AudioContext();
        gain = ctx.createGain();
        gain.connect(ctx.destination);
        ctx.onstatechange = () => {
          if (active) {
            blocked = ctx.state !== "running";
            update();
          }
        };
        fetch("/audio/new-order.mp3")
          .then((res) => (res.status === 200 ? res.arrayBuffer() : null))
          .then((buf) => buf && ctx.decodeAudioData(buf))
          .then((data) => {
            clip = data;
          })
          .catch(() => {});
      }
      const timeout = new Promise((_, reject) => setTimeout(reject, 2000));
      await Promise.race([ctx.resume(), timeout]);
      if (!active) return;
      if (ctx.state !== "running" || !navigator.locks) throw Error();
      mute = false;
      save("mute", false);
      if (!volume) {
        volume = 80;
        save("volume", volume);
      }
      blocked = false;
      update();
      ring(test);
    } catch {
      blocked = true;
      update();
    }
  }
  channel.onmessage = (e) => {
    if (e.data === "logout") signOut(false);
    if (e.data === "preferences") {
      volume = read("volume", 80);
      mute = read("mute", false);
      update();
    }
  };
  timer = setInterval(() => ring(), 300);
  return {
    state,
    enable,
    set(ids) {
      if (ids.join() !== pending.join()) until = 0;
      pending = ids;
      fresh = Date.now();
      ring();
    },
    prefs(v, m) {
      volume = v;
      mute = m;
      save("volume", v);
      save("mute", m);
      channel.postMessage("preferences");
      update();
      if (!mute) ring();
    },
    stop(broadcast) {
      active = false;
      clearInterval(timer);
      if (broadcast) channel.postMessage("logout");
      channel.close();
      ctx?.close();
    },
  };
}
