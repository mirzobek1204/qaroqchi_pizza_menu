const fs = require("node:fs");
const sharp = require("sharp");
async function build() {
  require("./alarms")();
  const dest = "public/assets/";
  fs.mkdirSync(dest + "leaflet", { recursive: true });
  for (const file of ["leaflet.js", "leaflet.css", "LICENSE"]) {
    const src =
      "node_modules/leaflet/" + (file === "LICENSE" ? "" : "dist/") + file;
    fs.copyFileSync(src, dest + "leaflet/" + file);
  }
  const names =
    "map-pin search heart shopping-bag user-round users chevron-down chevron-right chevron-left plus minus x trash-2 arrow-right phone clock-3 bike store navigation circle-check check clipboard-list layout-grid pizza settings bell bell-ring volume-2 volume-x log-out chart-no-axes-column tag pen-line eye eye-off archive rotate-ccw star crown flame package-check banknote timer truck circle-x receipt-text badge-percent sliders-horizontal cooking-pot compass utensils menu refresh-cw upload lock-keyhole copy map send camera arrow-up chef-hat badge-check qr-code maximize minimize locate-fixed panel-left printer download smartphone".split(
      " ",
    );
  const symbols = names.map(
    (n) =>
      '<symbol id="' +
      n +
      '" viewBox="0 0 24 24">' +
      fs
        .readFileSync("node_modules/lucide-static/icons/" + n + ".svg", "utf8")
        .split(/<svg[^>]*>/)[1]
        .split("</svg>")[0] +
      "</symbol>",
  );
  fs.writeFileSync(
    dest + "icons.svg",
    '<svg xmlns="http://www.w3.org/2000/svg">' + symbols.join("") + "</svg>",
  );
  fs.copyFileSync(
    "node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",
    dest + "manrope.woff2",
  );
  for (const [family, file] of [
    ["outfit", "outfit-latin-wght-normal.woff2"],
    ["dm-sans", "dm-sans-latin-wght-normal.woff2"],
  ])
    fs.copyFileSync(
      `node_modules/@fontsource-variable/${family}/files/${file}`,
      dest + file,
    );
  for (const [dir, name] of [
    ["lucide-static", "lucide"],
    ["@fontsource-variable/manrope", "manrope"],
    ["@fontsource-variable/outfit", "outfit"],
    ["@fontsource-variable/dm-sans", "dm-sans"],
  ])
    fs.copyFileSync("node_modules/" + dir + "/LICENSE", dest + name + ".txt");
  await sharp(dest + "logo-1.png")
    .resize(220)
    .webp({ quality: 95 })
    .toFile(dest + "logo.webp");
  for (const size of [192, 512]) {
    const inset = Math.round(size * 0.16);
    await sharp(dest + "logo-1.png")
      .resize(size - 2 * inset, size - 2 * inset, {
        fit: "contain",
        background: "#fffaf5",
      })
      .extend({
        left: inset,
        right: inset,
        top: inset,
        bottom: inset,
        background: "#fffaf5",
      })
      .flatten({ background: "#fffaf5" })
      .png()
      .toFile(dest + "icon-" + size + ".png");
  }
  fs.mkdirSync(dest + "small", { recursive: true });
  const inputs = new Set(require("./menu.json").map((p) => p.imagePath));
  for (const image of inputs) {
    if (!/^\/assets\/food\/[0-9]+\.webp$/.test(image)) continue;
    await sharp("public" + image)
      .resize(340, 340, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 77 })
      .toFile("public" + image.replace("/food/", "/small/"));
  }
  await sharp(dest + "banner.webp").metadata();
  console.log("34 ta tasvir, banner, shrift, logotip va belgilar tayyor");
}
build();
