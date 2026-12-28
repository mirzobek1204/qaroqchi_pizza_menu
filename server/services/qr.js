const QRCode = require("qrcode-terminal/vendor/QRCode");
const level = require("qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel");
const { check } = require("./settings");
module.exports = function qr(req, res) {
  const url = URL.parse(process.env.SITE_URL || "http://localhost:3000/");
  check(
    url &&
      ["https:", "http:"].includes(url.protocol) &&
      url.origin.length < 180,
    "SITE_URL manzilini tekshiring",
  );
  const qr = new QRCode(-1, level.M);
  qr.addData(url.origin + "/");
  qr.make();
  const n = qr.getModuleCount(),
    size = n + 8;
  let cells = "";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (qr.isDark(y, x)) cells += "M" + (x + 4) + " " + (y + 4) + "h1v1h-1Z";
  res
    .type("svg")
    .send(
      `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><title>${url.origin}/</title><rect width="100%" height="100%" fill="white"/><path d="${cells}"/></svg>`,
    );
};
