// Short local attention signals. Each pulse fades in and out, with peak amplitude < 0.90.
const fs = require("node:fs");
module.exports = function alarms() {
  const rate = 24000;
  fs.mkdirSync("admin/tones", { recursive: true });
  for (const [name, pulses] of Object.entries({
    signal: [
      [980, 1280, 0.23],
      [1280, 980, 0.23],
      [980, 1280, 0.23],
      [1280, 980, 0.23],
    ],
    pulse: [
      [830, 830, 0.14],
      [830, 830, 0.14],
      [830, 830, 0.14],
      [830, 830, 0.32],
    ],
    bell: [
      [1360, 1360, 0.45],
      [1080, 1080, 0.55],
    ],
  })) {
    const samples = [];
    for (const [start, end, duration] of pulses) {
      let phase = 0;
      for (let i = 0; i < duration * rate; i++) {
        const t = i / rate;
        phase +=
          (2 * Math.PI * (start + ((end - start) * t) / duration)) / rate;
        const amp =
          Math.min(t / 0.009, 1, (duration - t) / 0.035) *
          (name === "bell" ? Math.exp(-5 * t) : 1);
        samples.push(
          Math.round(
            29000 *
              amp *
              (0.74 * Math.sin(phase) +
                0.18 * Math.sin(phase * 2) +
                0.08 * Math.sin(phase * 3)),
          ),
        );
      }
      samples.push(...Array(1440).fill(0));
    }
    const wav = Buffer.alloc(44 + samples.length * 2);
    wav.write("RIFF");
    wav.writeUInt32LE(wav.length - 8, 4);
    wav.write("WAVEfmt ", 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(rate, 24);
    wav.writeUInt32LE(rate * 2, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write("data", 36);
    wav.writeUInt32LE(wav.length - 44, 40);
    samples.forEach((sample, i) => wav.writeInt16LE(sample, 44 + 2 * i));
    fs.writeFileSync("admin/tones/" + name + ".wav", wav);
  }
};
